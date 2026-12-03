import { useCallback } from "react";
import { useJournalState } from "../../lib/journalStore";
import { saveRecord } from "../../lib/records";
import type { ShopItem } from "../../types";

export function useShop() {
	const [items, setItems] = useJournalState<ShopItem[]>("shop", []);
	const saveItem = useCallback((item: ShopItem) => {
		setItems((current) => saveRecord(current, item));
	}, []);
	const removeItem = useCallback((id: string) => {
		setItems((current) => current.filter((item) => item.id !== id));
	}, [setItems]);
	return { items, saveItem, removeItem };
}
