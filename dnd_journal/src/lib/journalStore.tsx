import {
	createContext,
	Fragment,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { applyInventoryAction } from "./inventoryTransactions";
import type {
	InventoryAction,
	InventoryFeedback,
} from "./inventoryTransactions";
import { validateImportedSnapshot } from "./journalSnapshot";
import type { Snapshot } from "./journalSnapshot";

type FileOperation = "import" | "export";
type FileFeedback = { message: string; error: boolean };

type JournalContextValue = {
	snapshot: Snapshot;
	setSnapshot: Dispatch<SetStateAction<Snapshot>>;
	inventoryFeedback: InventoryFeedback | null;
	runInventoryAction: (action: InventoryAction, id: string) => void;
	saving: boolean;
	dirty: boolean;
	saveError: string;
	path: string;
	retrySave: () => void;
	fileOperation: FileOperation | null;
	fileFeedback: FileFeedback | null;
	transferSave: (operation: FileOperation) => Promise<void>;
};

const JournalContext = createContext<JournalContextValue | null>(null);

export function JournalProvider({ children }: { children: ReactNode }) {
	const [{ snapshot, inventoryFeedback }, setJournal] = useState<{
		snapshot: Snapshot;
		inventoryFeedback: InventoryFeedback | null;
	}>({ snapshot: {}, inventoryFeedback: null });
	const [savedJson, setSavedJson] = useState("{}");

	const [loaded, setLoaded] = useState(false);
	const [loadError, setLoadError] = useState("");
	const [saveError, setSaveError] = useState("");
	const [saving, setSaving] = useState(false);
	const [path, setPath] = useState("");
	const [fileOperation, setFileOperation] = useState<FileOperation | null>(
		null,
	);
	const [fileFeedback, setFileFeedback] = useState<FileFeedback | null>(null);
	const [journalVersion, setJournalVersion] = useState(0);

	const [retryVersion, setRetryVersion] = useState(0);

	// Save operations are executed sequentially.
	const saveQueue = useRef<Promise<void>>(Promise.resolve());
	const activeFileOperation = useRef<FileOperation | null>(null);

	const setSnapshot = useCallback<Dispatch<SetStateAction<Snapshot>>>(
		(update) => {
			setJournal((current) => ({
				...current,
				snapshot:
					typeof update === "function" ? update(current.snapshot) : update,
			}));
		},
		[],
	);

	const runInventoryAction = useCallback(
		(action: InventoryAction, id: string) => {
			if (activeFileOperation.current === "import") return;
			const newItemId = crypto.randomUUID();
			setJournal((current) =>
				applyInventoryAction(current.snapshot, action, id, newItemId),
			);
		},
		[],
	);

	// Load the journal when the application starts.
	useEffect(() => {
		let cancelled = false;

		async function load() {
			try {
				const [data, databasePath] = await Promise.all([
					invoke<Snapshot>("load_journal"),
					invoke<string>("database_path"),
				]);

				if (cancelled) return;

				if (data === null || typeof data !== "object" || Array.isArray(data)) {
					throw new Error("The saved journal has an invalid format.");
				}

				setSnapshot(data);
				setSavedJson(JSON.stringify(data));
				setPath(databasePath);
				setLoaded(true);
			} catch (error) {
				if (!cancelled) {
					setLoadError(String(error));
				}
			}
		}

		void load();

		return () => {
			cancelled = true;
		};
	}, [setSnapshot]);

	// Check whether the current journal differs from the saved version.
	const dirty = JSON.stringify(snapshot) !== savedJson;
	const importing = fileOperation === "import";

	// Manually retry a failed save.
	const retrySave = useCallback(() => {
		setRetryVersion((current) => current + 1);
	}, []);

	// Automatically save whenever journal data changes.
	useEffect(() => {
		if (!loaded || !dirty || importing) return;

		const json = JSON.stringify(snapshot);

		// A short delay prevents unnecessary database writes
		// when several changes happen in quick succession.
		const timeoutId = window.setTimeout(() => {
			if (activeFileOperation.current === "import") return;

			saveQueue.current = saveQueue.current
				.catch(() => {
					// A failed operation must not block future saves.
				})
				.then(async () => {
					setSaving(true);
					setSaveError("");

					try {
						await invoke("save_journal", {
							snapshot: JSON.parse(json) as Snapshot,
						});

						setSavedJson(json);
					} catch (error) {
						setSaveError(String(error));
					} finally {
						setSaving(false);
					}
				});
		}, 250);

		return () => {
			window.clearTimeout(timeoutId);
		};
	}, [snapshot, savedJson, loaded, dirty, retryVersion, importing]);

	async function transferSave(operation: FileOperation) {
		if (activeFileOperation.current) return;
		activeFileOperation.current = operation;
		setFileOperation(operation);
		setFileFeedback(null);

		try {
			if (operation === "export") {
				const exported = await invoke<boolean>("export_journal_file", {
					snapshot,
				});
				if (exported) {
					setFileFeedback({ message: "Journal exported.", error: false });
				}
				return;
			}

			const data = await invoke<unknown>("read_journal_file");
			if (data === null) return;
			const imported = validateImportedSnapshot(data);

			// Finish older writes before replacing the journal.
			await saveQueue.current;
			await invoke("save_journal", { snapshot: imported });
			setJournal({ snapshot: imported, inventoryFeedback: null });
			setSavedJson(JSON.stringify(imported));
			setSaveError("");
			setJournalVersion((version) => version + 1);
			setFileFeedback({ message: "Journal imported.", error: false });
		} catch (error) {
			setFileFeedback({
				message: error instanceof Error ? error.message : String(error),
				error: true,
			});
		} finally {
			activeFileOperation.current = null;
			setFileOperation(null);
		}
	}

	// Show an error if the journal cannot be loaded.
	if (loadError) {
		return (
			<main style={{ padding: 24 }}>
				<p role="alert">Could not open the journal: {loadError}</p>

				<button type="button" onClick={() => window.location.reload()}>
					Try again
				</button>
			</main>
		);
	}

	// Wait until the existing journal has finished loading.
	if (!loaded) {
		return <main style={{ padding: 24 }}>Loading journal...</main>;
	}

	return (
		<JournalContext.Provider
			value={{
				snapshot,
				setSnapshot,
				inventoryFeedback,
				runInventoryAction,
				saving,
				dirty,
				saveError,
				path,
				retrySave,
				fileOperation,
				fileFeedback,
				transferSave,
			}}
		>
			<Fragment key={journalVersion}>{children}</Fragment>
		</JournalContext.Provider>
	);
}

// Access the current journal saving status.
export function useJournalStatus() {
	const context = useContext(JournalContext);

	if (!context) {
		throw new Error("useJournalStatus must be used inside JournalProvider.");
	}

	return {
		saving: context.saving,
		dirty: context.dirty,
		saveError: context.saveError,
		path: context.path,
		retrySave: context.retrySave,
		fileOperation: context.fileOperation,
		fileFeedback: context.fileFeedback,
		transferSave: context.transferSave,
	};
}

export function useInventoryActions() {
	const context = useContext(JournalContext);
	if (!context) {
		throw new Error("useInventoryActions must be used inside JournalProvider.");
	}
	return {
		feedback: context.inventoryFeedback,
		run: context.runInventoryAction,
	};
}

// A shared-state hook that automatically saves changes.
export function useJournalState<T>(
	key: string,
	initialValue: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
	const context = useContext(JournalContext);

	if (!context) {
		throw new Error("useJournalState must be used inside JournalProvider.");
	}

	const { snapshot, setSnapshot } = context;

	const [fallback] = useState<T>(initialValue);

	const value = Object.prototype.hasOwnProperty.call(snapshot, key)
		? (snapshot[key] as T)
		: fallback;

	const setValue = useCallback<Dispatch<SetStateAction<T>>>(
		(action) => {
			setSnapshot((current) => {
				const previous = Object.prototype.hasOwnProperty.call(current, key)
					? (current[key] as T)
					: fallback;

				const next =
					typeof action === "function"
						? (action as (previous: T) => T)(previous)
						: action;

				return {
					...current,
					[key]: next,
				};
			});
		},
		[key, fallback, setSnapshot],
	);

	return [value, setValue];
}
