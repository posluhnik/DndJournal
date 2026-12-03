import { isFillColor } from "../features/drawing/types";
import { denominations } from "../features/wallet/currency";

export type Snapshot = Record<string, unknown>;

function isRecord(value: unknown): value is Snapshot {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasText(record: Snapshot, keys: string[]): boolean {
	return keys.every((key) => typeof record[key] === "string");
}

function isNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isQuantity(value: unknown, minimum = 0): boolean {
	return isNumber(value) && Number.isSafeInteger(value) && value >= minimum;
}

function isList(value: unknown, check: (entry: unknown) => boolean): boolean {
	return Array.isArray(value) && value.every((entry) => check(entry));
}

function isItem(value: unknown): value is Snapshot {
	return (
		isRecord(value) &&
		hasText(value, ["id", "name", "category", "weightUnit", "notes"]) &&
		isQuantity(value.quantity) &&
		(value.unitWeight === undefined ||
			(isNumber(value.unitWeight) && value.unitWeight >= 0))
	);
}

function hasRecordKind(kind: unknown): boolean {
	return kind === undefined || kind === "known" || kind === "unknown";
}

function isShopItem(value: unknown): boolean {
	return (
		isItem(value) &&
		isQuantity(value.price) &&
		denominations.some(({ code }) => value.currency === code) &&
		hasRecordKind(value.kind) &&
		(value.sourceItemId === undefined || typeof value.sourceItemId === "string")
	);
}

function isIngredient(value: unknown): boolean {
	return (
		isRecord(value) &&
		hasText(value, ["itemId", "name", "category"]) &&
		isQuantity(value.quantity, 1)
	);
}

function isRecipe(value: unknown): boolean {
	return (
		isRecord(value) &&
		hasText(value, ["id", "name", "materials", "output", "notes"]) &&
		isQuantity(value.outputQuantity, 1) &&
		hasRecordKind(value.kind) &&
		(value.ingredients === undefined ||
			isList(value.ingredients, isIngredient)) &&
		(value.unresolvedMaterials === undefined ||
			isList(
				value.unresolvedMaterials,
				(material) => typeof material === "string",
			))
	);
}

function isPoint(value: unknown): boolean {
	return isRecord(value) && isNumber(value.x) && isNumber(value.y);
}

function isStroke(value: unknown): boolean {
	if (!isRecord(value)) return false;
	if (value.tool === "fill")
		return isFillColor(value.color) && isPoint(value.point);
	return (
		(value.tool === "pen" || value.tool === "eraser") &&
		isNumber(value.width) &&
		typeof value.color === "string" &&
		isList(value.points, isPoint)
	);
}

function isDrawing(value: unknown): boolean {
	const isFrame = (frame: unknown) => isList(frame, isStroke);
	return (
		isRecord(value) &&
		isList(value.past, isFrame) &&
		isFrame(value.present) &&
		isList(value.future, isFrame)
	);
}

const sections: Record<string, (value: unknown) => boolean> = {
	backpack: (value) => isList(value, isItem),
	shop: (value) => isList(value, isShopItem),
	recipes: (value) => isList(value, isRecipe),
	wallet: (value) =>
		isRecord(value) &&
		denominations.every(({ code }) => isQuantity(value[code])),
	drawings: (value) => isRecord(value) && Object.values(value).every(isDrawing),
};

export function validateImportedSnapshot(value: unknown): Snapshot {
	if (!isRecord(value)) {
		throw new Error("The selected file contains invalid journal data.");
	}

	for (const [section, check] of Object.entries(sections)) {
		if (
			Object.prototype.hasOwnProperty.call(value, section) &&
			!check(value[section])
		) {
			throw new Error(
				`The selected save has invalid data in its ${section} section.`,
			);
		}
	}

	return value;
}
