import { parseManualMaterials } from "../features/recipes/manualMaterials";
import { emptyWallet } from "../features/wallet/currency";
import type { Wallet } from "../features/wallet/currency";
import type { JournalItem, Recipe, ShopItem } from "../types";
import { normalizeItemName } from "./backpackLinks";
import type { Snapshot } from "./journalSnapshot";
import { saveRecord } from "./records";

export type InventoryAction = "craft" | "buy";
export type InventoryFeedback = {
	tab: "recipes" | "shop";
	message: string;
	error: boolean;
};

type Transaction = { snapshot: Snapshot; message: string } | string;

function craft(snapshot: Snapshot, id: string, newItemId: string): Transaction {
	const recipes = (snapshot.recipes as Recipe[] | undefined) ?? [];
	const recipe = recipes.find((entry) => entry.id === id);
	if (!recipe) return "This recipe is no longer available.";

	const output = recipe.output.trim();
	if (
		!output ||
		!Number.isSafeInteger(recipe.outputQuantity) ||
		recipe.outputQuantity < 1
	) {
		return "Set a valid output item and quantity before crafting.";
	}

	const backpack = (snapshot.backpack as JournalItem[] | undefined) ?? [];
	const savedIngredients = recipe.ingredients ?? [];
	// A manual recipe may gain the previously unlinked items after it was saved.
	const manualMaterials = savedIngredients.length
		? (recipe.unresolvedMaterials ?? []).join("\n")
		: recipe.materials;
	const parsed = parseManualMaterials(manualMaterials, backpack);
	if (parsed.unresolved.length) {
		return `Link “${parsed.unresolved[0]}” before crafting.`;
	}
	const ingredients = [...savedIngredients, ...parsed.ingredients];
	if (!ingredients.length) return "Add at least one material before crafting.";

	const itemsById = new Map(backpack.map((item) => [item.id, item]));
	const required = new Map<string, number>();
	for (const { itemId, quantity, name } of ingredients) {
		const total = (required.get(itemId) ?? 0) + quantity;
		if (
			!Number.isSafeInteger(quantity) ||
			quantity < 1 ||
			!Number.isSafeInteger(total)
		) {
			return `Check the recipe quantity for ${name}.`;
		}
		const item = itemsById.get(itemId);
		if (!item) return `${name} is missing from the backpack.`;
		if (item.quantity < total) {
			return `Need ${total} × ${item.name}. You have ${item.quantity}.`;
		}
		required.set(itemId, total);
	}

	const remaining = backpack.map((item) => {
		const used = required.get(item.id);
		return used ? { ...item, quantity: item.quantity - used } : item;
	});
	const outputName = normalizeItemName(output);
	const matches = remaining.filter(
		(item) => normalizeItemName(item.name) === outputName,
	);
	if (matches.length > 1) {
		return `More than one backpack item is named ${output}. Use a unique output name.`;
	}
	const existing = matches[0];
	const quantity = (existing?.quantity ?? 0) + recipe.outputQuantity;
	if (!Number.isSafeInteger(quantity))
		return `There is no room in the ${output} stack.`;
	const product: JournalItem = existing
		? { ...existing, quantity }
		: {
				id: newItemId,
				name: output,
				category: "Other",
				quantity,
				notes: "",
				weightUnit: "",
			};

	return {
		snapshot: { ...snapshot, backpack: saveRecord(remaining, product) },
		message: `Crafted ${recipe.outputQuantity} × ${output}.`,
	};
}

function buy(snapshot: Snapshot, id: string, newItemId: string): Transaction {
	const shop = (snapshot.shop as ShopItem[] | undefined) ?? [];
	const listing = shop.find((entry) => entry.id === id);
	if (!listing) return "This shop item is no longer available.";
	if (!Number.isSafeInteger(listing.quantity) || listing.quantity < 1) {
		return `${listing.name} is out of stock.`;
	}

	const { price, currency } = listing;
	const wallet = (snapshot.wallet as Wallet | undefined) ?? emptyWallet();
	const balance = wallet[currency];
	if (
		!Number.isSafeInteger(price) ||
		price < 0 ||
		!Number.isSafeInteger(balance)
	) {
		return "Check the item's price and coin denomination.";
	}
	if (balance < price)
		return `Need ${price} ${currency}. You have ${balance} ${currency}.`;

	const backpack = (snapshot.backpack as JournalItem[] | undefined) ?? [];
	const { name, category, unitWeight, weightUnit, notes } = listing;
	const listingName = normalizeItemName(name);
	const existing =
		backpack.find((item) => item.id === listing.sourceItemId) ??
		backpack.find(
			(item) =>
				normalizeItemName(item.name) === listingName &&
				item.category === category &&
				item.unitWeight === unitWeight &&
				item.weightUnit === weightUnit &&
				item.notes === notes,
		);
	const quantity = (existing?.quantity ?? 0) + 1;
	if (!Number.isSafeInteger(quantity))
		return `There is no room in the ${name} stack.`;
	const purchased: JournalItem = existing
		? { ...existing, quantity }
		: {
				id: newItemId,
				name,
				category,
				unitWeight,
				weightUnit,
				notes,
				quantity,
			};

	return {
		snapshot: {
			...snapshot,
			backpack: saveRecord(backpack, purchased),
			shop: saveRecord(shop, { ...listing, quantity: listing.quantity - 1 }),
			wallet: { ...wallet, [currency]: balance - price },
		},
		message: `Bought ${name} for ${price} ${currency}.`,
	};
}

export function applyInventoryAction(
	snapshot: Snapshot,
	action: InventoryAction,
	id: string,
	newItemId: string,
): { snapshot: Snapshot; inventoryFeedback: InventoryFeedback } {
	const result =
		action === "craft"
			? craft(snapshot, id, newItemId)
			: buy(snapshot, id, newItemId);
	const tab = action === "craft" ? "recipes" : "shop";
	return typeof result === "string"
		? { snapshot, inventoryFeedback: { tab, message: result, error: true } }
		: {
				snapshot: result.snapshot,
				inventoryFeedback: { tab, message: result.message, error: false },
			};
}
