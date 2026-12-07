import DiceBox from "@3d-dice/dice-box";
import { dieSides, maxAnimatedDice } from "./diceRolls";
import type { DiceTrayRequest, DiceTrayResponse } from "./diceRolls";
import { getDiceSkin } from "./diceSkins";
import "./diceTrayFrame.css";

let ready: Promise<DiceBox> | undefined;
let rolling = false;

async function initialize() {
	const skin = getDiceSkin(new URLSearchParams(window.location.search).get("skin"));
	const box = new DiceBox({
		container: "#dice-tray",
		assetPath: `${import.meta.env.BASE_URL}dice-box/`,
		theme: skin.id,
		themeColor: skin.color,
		// The glow layer is installed in DiceBox's on-screen renderer.
		offscreen: false,
		scale: 5,
	});
	if (!box.canvas) throw new Error("WebGL is unavailable.");
	await box.init();
	return box;
}

window.addEventListener("message", async (event: MessageEvent<DiceTrayRequest>) => {
	if (event.source !== window.parent || event.origin !== window.location.origin) return;
	const port = event.ports[0];
	if (event.data?.type !== "roll-dice" || !port) return;
	const { dice } = event.data;
	let response: DiceTrayResponse = null;
	const invalidSelection = dice.some(({ sides, quantity }) =>
		!dieSides.includes(sides) || !Number.isInteger(quantity) || quantity < 1,
	);
	const count = dice.reduce((sum, { quantity }) => sum + quantity, 0);
	if (rolling || invalidSelection || count === 0 || count > maxAnimatedDice) {
		port.postMessage(response);
		port.close();
		return;
	}

	rolling = true;
	try {
		const box = await (ready ??= initialize());
		response = await box.roll(
			dice.map(({ sides, quantity }) => ({ sides, qty: quantity })),
		);
	} catch (error) {
		console.warn("3D dice roll failed", error);
	} finally {
		rolling = false;
		port.postMessage(response);
		port.close();
	}
});
