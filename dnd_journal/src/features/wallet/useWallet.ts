import { useState } from "react";
import { useJournalState } from "../../lib/journalStore";
import {
	denominations,
	emptyWallet,
	parseWalletDraft,
	walletToDraft,
} from "./currency";
import type { CoinCode, Wallet, WalletDraft } from "./currency";

export function useWallet() {
	const [balances, setBalances] = useJournalState<Wallet>(
		"wallet",
		emptyWallet,
	);
	const [edits, setEdits] = useState<Partial<WalletDraft>>({});
	const drafts = { ...walletToDraft(balances), ...edits };
	const [error, setError] = useState("");
	const [applied, setApplied] = useState(false);
	const dirty = denominations.some(
		({ code }) => drafts[code] !== String(balances[code]),
	);

	function setDraft(code: CoinCode, value: string) {
		setEdits((current) => {
			const next = { ...current };
			if (value === String(balances[code])) delete next[code];
			else next[code] = value;
			return next;
		});
		setError("");
		setApplied(false);
	}

	function adjust(code: CoinCode, delta: number) {
		const current = Number(drafts[code]);
		const value = Number.isSafeInteger(current) ? current : balances[code];
		setDraft(
			code,
			String(Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, value + delta))),
		);
	}

	function apply() {
		const parsed = parseWalletDraft(drafts);
		if (!parsed.ok) {
			setError(parsed.error);
			setApplied(false);
			return;
		}
		setBalances((current) => {
			const updated = { ...current };
			for (const { code } of denominations) {
				if (edits[code] !== undefined) updated[code] = parsed.wallet[code];
			}
			return updated;
		});
		setEdits({});
		setError("");
		setApplied(true);
	}

	return { balances, drafts, error, applied, dirty, setDraft, adjust, apply };
}
