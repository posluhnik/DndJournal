import DiceBox from "@3d-dice/dice-box";
import { dieSides, maxAnimatedDice } from "./diceRolls";
import type { DiceTrayRequest, DiceTrayResponse } from "./diceRolls";
import "./diceTrayFrame.css";

let ready: Promise<DiceBox> | undefined;
let rolling = false;

async function initialize() {
	const userAgent = navigator.userAgent;
	// WebKitGTK can expose OffscreenCanvas without supporting WebGL in a worker.
	const usesWebKitGTK = userAgent.includes("Linux") &&
		userAgent.includes("AppleWebKit/") && userAgent.includes("Version/");
	const box = new DiceBox({
		container: "#dice-tray",
		assetPath: `${import.meta.env.BASE_URL}dice-box/`,
		offscreen: !usesWebKitGTK,
		themeColor: "#8a3547",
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
