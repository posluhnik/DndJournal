declare module "@3d-dice/dice-box" {
	export default class DiceBox {
		constructor(options: {
			container: string;
			assetPath: string;
			offscreen?: boolean;
			theme?: string;
			themeColor?: string;
			scale: number;
			onThemeConfigLoaded?: (theme?: { stylesheet?: unknown }) => void;
		});
		canvas?: HTMLCanvasElement;
		init(): Promise<DiceBox>;
		roll(dice: { qty: number; sides: number }[]): Promise<
			{ sides: number; value: number }[]
		>;
	}
}
