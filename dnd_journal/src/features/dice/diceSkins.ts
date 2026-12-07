export const diceSkins = [
	{ id: "myskin", label: "Stained Dice", color: "#242b30" },
	{ id: "default", label: "Original", color: "#8a3547" },
] as const;

export type DiceSkin = (typeof diceSkins)[number];

export function getDiceSkin(id: string | null): DiceSkin {
	return diceSkins.find((skin) => skin.id === id) ?? diceSkins[0];
}
