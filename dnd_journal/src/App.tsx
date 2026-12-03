import { useState } from "react";
import { CollectionTabs } from "./components/CollectionTabs";
import { ItemDescription } from "./components/ItemDescription";
import type { DescriptionSize } from "./components/ItemDescription";
import { Modal } from "./components/Modal";
import { BackpackPanel } from "./features/backpack/BackpackPanel";
import { useBackpack } from "./features/backpack/useBackpack";
import { DiceRoller } from "./features/dice/DiceRoller";
import { DrawingWorkspace } from "./features/drawing/DrawingWorkspace";
import { useDrawingHistory } from "./features/drawing/useDrawingHistory";
import { RecipesPanel } from "./features/recipes/RecipesPanel";
import { useRecipes } from "./features/recipes/useRecipes";
import { ShopPanel } from "./features/shop/ShopPanel";
import { useShop } from "./features/shop/useShop";
import { WalletPanel } from "./features/wallet/WalletPanel";
import { useWallet } from "./features/wallet/useWallet";
import { useInventoryActions, useJournalStatus } from "./lib/journalStore";

import "./App.css";
import "./components/selection.css";
import "./JournalStatusBar.css";

export default function App() {
	const backpack = useBackpack();
	const shop = useShop();
	const recipes = useRecipes();
	const wallet = useWallet();

	const persistence = useJournalStatus();
	const { fileOperation, fileFeedback, transferSave } = persistence;

	const inventory = useInventoryActions();
	const [selection, setSelection] = useState<{ tab: "backpack" | "shop"; id: string } | null>(null);
	const [descriptionHidden, setDescriptionHidden] = useState(false);
	const [descriptionSize, setDescriptionSize] = useState<DescriptionSize>({ width: 280, height: 130 });
	const [confirmImport, setConfirmImport] = useState(false);

	const selectedShopItem = selection?.tab === "shop"
		? shop.items.find((item) => item.id === selection.id)
		: undefined;
	const selectedItem = selection?.tab === "backpack"
		? backpack.items.find((item) => item.id === selection.id)
		: selectedShopItem;
	const selectedPage = selection && selectedItem ? `${selection.tab}:${selection.id}` : "workspace";
	const linkedItem = selectedShopItem?.sourceItemId
		? backpack.items.find((item) => item.id === selectedShopItem.sourceItemId)
		: undefined;
	const drawing = useDrawingHistory(selectedPage);

	function selectItem(tab: "backpack" | "shop", id: string) {
		setSelection({ tab, id });
		setDescriptionHidden(false);
	}

	const statusText = persistence.saveError
		? "Save failed"
		: persistence.saving
			? "Saving..."
			: persistence.dirty
				? "Changes pending..."
				: "All changes saved";

	const statusKind = persistence.saveError
		? "error"
		: persistence.saving || persistence.dirty
			? "pending"
			: "saved";
	const fileStatusText = fileOperation === "import"
		? "Importing journal..."
		: "Exporting journal...";

	return (
		<main className="app-shell" aria-label="D&D Journal">
			<header className="journal-statusbar">
				<div className="journal-statusbar__brand">D&D Journal</div>

				<div className="journal-statusbar__right">
					<div
						className={`journal-statusbar__status is-${fileOperation ? "pending" : statusKind}`}
						role="status"
						aria-live="polite"
					>
						<span className="journal-statusbar__indicator" aria-hidden="true" />

						<span>{fileOperation ? fileStatusText : statusText}</span>
					</div>

					{persistence.saveError && (
						<>
							<span
								className="journal-statusbar__error"
								role="alert"
								title={persistence.saveError}
							>
								{persistence.saveError}
							</span>

							<button
								className="journal-statusbar__button"
								type="button"
								disabled={fileOperation !== null}
								onClick={persistence.retrySave}
							>
								Retry
							</button>
						</>
					)}

					{fileFeedback && (
						<span
							className={`journal-statusbar__feedback${fileFeedback.error ? " is-error" : ""}`}
							role={fileFeedback.error ? "alert" : "status"}
						>
							{fileFeedback.message}
						</span>
					)}

					<button
						className="journal-statusbar__button"
						type="button"
						disabled={fileOperation !== null}
						onClick={() => setConfirmImport(true)}
					>
						Import save
					</button>
					<button
						className="journal-statusbar__button"
						type="button"
						disabled={fileOperation !== null}
						onClick={() => void transferSave("export")}
					>
						Export save
					</button>

					<details className="journal-statusbar__database">
						<summary>Database</summary>
						<code>{persistence.path}</code>
					</details>
				</div>
			</header>

			{confirmImport && (
				<Modal title="Import journal save" onClose={() => setConfirmImport(false)}>
					<p className="journal-import-message">
						Importing replaces your current journal, including unsaved changes.
						Export a copy first if you want to keep it.
					</p>
					<div className="dialog-footer">
						<button className="text-button" type="button" onClick={() => setConfirmImport(false)}>
							Cancel
						</button>
						<button
							className="primary-button"
							type="button"
							onClick={() => {
								setConfirmImport(false);
								void transferSave("import");
							}}
						>
							Choose file and import
						</button>
					</div>
				</Modal>
			)}

			<div className="workspace" inert={fileOperation === "import"}>
				<DrawingWorkspace key={selectedPage} {...drawing} />

				{selectedItem && (
					<ItemDescription
						name={selectedItem.name}
						notes={selectedItem.notes.trim() || linkedItem?.notes.trim() || ""}
						hidden={descriptionHidden}
						size={descriptionSize}
						onResize={setDescriptionSize}
						onToggle={() => setDescriptionHidden((hidden) => !hidden)}
					/>
				)}

				<aside className="inventory-column" aria-label="Inventory and currency">
					<WalletPanel wallet={wallet} />

					<CollectionTabs
						feedback={inventory.feedback}
						counts={{
							backpack: backpack.items.length,
							recipes: recipes.recipes.length,
							shop: shop.items.length,
						}}
						panels={{
							backpack: (
								<BackpackPanel
									backpack={backpack}
									selectedId={selection?.tab === "backpack" ? selection.id : null}
									onSelect={(id) => selectItem("backpack", id)}
								/>
							),

							recipes: (
								<RecipesPanel
									collection={recipes}
									backpackItems={backpack.items}
									onCraft={(id) => inventory.run("craft", id)}
								/>
							),

							shop: (
								<ShopPanel
									shop={shop}
									backpackItems={backpack.items}
									selectedId={selection?.tab === "shop" ? selection.id : null}
									onSelect={(id) => selectItem("shop", id)}
									onBuy={(id) => inventory.run("buy", id)}
								/>
							),
						}}
					/>
				</aside>
				<DiceRoller />
			</div>
		</main>
	);
}
