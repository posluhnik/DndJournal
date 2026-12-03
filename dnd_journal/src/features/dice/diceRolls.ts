export const dieSides = [4, 6, 8, 10, 12, 20] as const;
export const maxAnimatedDice = 30;

export type DieSides = (typeof dieSides)[number];
export type DiceSelection = { sides: DieSides; quantity: number };
export type DiceGroup = { sides: DieSides; rolls: number[] };

export type DiceTrayRequest = { type: "roll-dice"; dice: DiceSelection[] };
export type DiceTrayResponse = { sides: number; value: number }[] | null;

export function rollInstantly(dice: DiceSelection[]): DiceGroup[] {
	return dice.map(({ sides, quantity }) => ({
		sides,
		rolls: Array.from(
			{ length: quantity },
			() => Math.floor(Math.random() * sides) + 1,
		),
	}));
}

export function rollInTray(
	tray: Window,
	dice: DiceSelection[],
	signal: AbortSignal,
): Promise<DiceGroup[]> {
	return new Promise((resolve, reject) => {
		const { port1, port2 } = new MessageChannel();
		const timeout = window.setTimeout(unavailable, 15_000);

		function cleanup() {
			window.clearTimeout(timeout);
			signal.removeEventListener("abort", unavailable);
			port1.close();
		}

		function unavailable() {
			cleanup();
			reject(new Error("3D dice tray did not return a result."));
		}

		signal.addEventListener("abort", unavailable, { once: true });
		port1.onmessage = (event: MessageEvent<DiceTrayResponse>) => {
			const values = event.data;
			if (!Array.isArray(values)) return unavailable();
			const groups = dice.map(({ sides }) => ({
				sides,
				rolls: values.filter((die) => die?.sides === sides).map((die) => die.value),
			}));
			const expectedCount = dice.reduce((sum, { quantity }) => sum + quantity, 0);
			const invalidResults = groups.some(({ sides, rolls }, index) =>
				rolls.length !== dice[index].quantity ||
				rolls.some((value) => !Number.isInteger(value) || value < 1 || value > sides),
			);
			if (values.length !== expectedCount || invalidResults) return unavailable();
			cleanup();
			resolve(groups);
		};
		const request: DiceTrayRequest = { type: "roll-dice", dice };
		try {
			tray.postMessage(request, window.location.origin, [port2]);
		} catch {
			port2.close();
			unavailable();
		}
	});
}
