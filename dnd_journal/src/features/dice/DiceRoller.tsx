import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "../../Icons";
import { dieSides, maxAnimatedDice, rollInstantly, rollInTray } from "./diceRolls";
import type { DiceGroup, DiceSelection, DieSides } from "./diceRolls";
import "./dice.css";

const maxDicePerType = 100;
const diceDisplayTime = 5000;

type RollResult = {
	total: number;
	groups: DiceGroup[];
};

type AnimatedRoll = {
	id: number;
	dice: DiceSelection[];
	controller: AbortController;
	started: boolean;
};

export function DiceRoller() {
	const launcherRef = useRef<HTMLButtonElement>(null);
	const trayRef = useRef<HTMLIFrameElement>(null);
	const activeRoll = useRef<AnimatedRoll | null>(null);
	const nextRollId = useRef(0);
	const dismissTimer = useRef<number | undefined>(undefined);
	const menuId = useId();
	const titleId = useId();
	const [open, setOpen] = useState(false);
	const [animate, setAnimate] = useState(
		() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
	);
	const [animationUnavailable, setAnimationUnavailable] = useState(false);
	const [scene, setScene] = useState<number | null>(null);
	const [rolling, setRolling] = useState(false);
	const [quantities, setQuantities] = useState<Partial<Record<DieSides, string>>>(
		{},
	);
	const [result, setResult] = useState<RollResult | null>(null);
	const dice = dieSides.map((sides) => ({
		sides,
		quantity: Number(quantities[sides] ?? 0),
	}));
	const hasDice = dice.some(({ quantity }) => quantity !== 0);
	const tooManyToAnimate =
		dice.reduce((sum, { quantity }) => sum + quantity, 0) > maxAnimatedDice;
	const animationEnabled = animate && !animationUnavailable;

	useEffect(() => {
		if (open) return () => launcherRef.current?.focus();
	}, [open]);

	useEffect(() => () => {
		window.clearTimeout(dismissTimer.current);
		activeRoll.current?.controller.abort();
		activeRoll.current = null;
	}, []);

	function finishRoll(groups: DiceGroup[]) {
		const total = groups
			.flatMap(({ rolls }) => rolls)
			.reduce((sum, roll) => sum + roll, 0);
		setResult({ total, groups });
	}

	function removeDice() {
		window.clearTimeout(dismissTimer.current);
		activeRoll.current?.controller.abort();
		activeRoll.current = null;
		setRolling(false);
		setScene(null);
	}

	function clearRoll() {
		removeDice();
		setResult(null);
	}

	function rollDice(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (activeRoll.current || !hasDice || !event.currentTarget.checkValidity()) return;

		removeDice();
		const selected = dice.filter(({ quantity }) => quantity > 0);
		if (!animationEnabled || tooManyToAnimate) {
			finishRoll(rollInstantly(selected));
			return;
		}

		const id = ++nextRollId.current;
		activeRoll.current = { id, dice: selected, controller: new AbortController(), started: false };
		setRolling(true);
		setScene(id);
	}

	async function animateRoll(id: number) {
		const roll = activeRoll.current;
		const tray = trayRef.current?.contentWindow;
		if (!roll || roll.id !== id || roll.started || !tray) return;

		roll.started = true;
		const { signal } = roll.controller;
		try {
			const groups = await rollInTray(tray, roll.dice, signal);
			if (signal.aborted) return;
			finishRoll(groups);
			dismissTimer.current = window.setTimeout(() => {
				setScene((current) => current === id ? null : current);
			}, diceDisplayTime);
		} catch {
			if (!signal.aborted) {
				setAnimationUnavailable(true);
				setScene(null);
				finishRoll(rollInstantly(roll.dice));
			}
		} finally {
			if (activeRoll.current === roll) {
				activeRoll.current = null;
				setRolling(false);
			}
		}
	}

	return (
		<>
			{scene !== null && (
				<iframe
					key={scene}
					ref={trayRef}
					className="dice-tray"
					title="3D dice tray"
					src={`${import.meta.env.BASE_URL}dice-tray.html`}
					tabIndex={-1}
					aria-hidden="true"
					onLoad={() => void animateRoll(scene)}
				/>
			)}
			<button
				ref={launcherRef}
				className="dice-launcher"
				type="button"
				title="Dice roller"
				aria-label="Dice roller"
				aria-haspopup="dialog"
				aria-expanded={open}
				aria-controls={open ? menuId : undefined}
				onClick={() => setOpen((current) => !current)}
			>
				<Icon name="dice" size={26} />
			</button>
			{open && (
				<section
					id={menuId}
					className="item-dialog dice-dialog"
					role="dialog"
					aria-labelledby={titleId}
					onKeyDown={(event) => {
						if (event.key !== "Escape") return;
						event.stopPropagation();
						setOpen(false);
					}}
				>
					<header className="dialog-header">
						<h2 id={titleId}>Dice roller</h2>
						<button
							className="close-button"
							type="button"
							aria-label="Close dice roller"
							autoFocus
							onClick={() => setOpen(false)}
						>
							×
						</button>
					</header>
					<form onSubmit={rollDice}>
						<div className="dialog-fields dice-quantities">
							{dieSides.map((sides) => (
								<label key={sides}>
									d{sides}
									<input
										aria-label={`d${sides} quantity`}
										type="number"
										inputMode="numeric"
										min={0}
										max={maxDicePerType}
										step={1}
										disabled={rolling}
										value={quantities[sides] ?? "0"}
										onChange={(event) => {
											const quantity = event.currentTarget.value;
											setQuantities((current) => ({
												...current,
												[sides]: quantity,
											}));
										}}
									/>
								</label>
							))}
						</div>
						<div className="dice-animation">
							<label>
								<input
									type="checkbox"
									checked={animationEnabled}
									disabled={rolling}
									onChange={(event) => {
										setAnimate(event.currentTarget.checked);
										setAnimationUnavailable(false);
										if (!event.currentTarget.checked) removeDice();
									}}
								/>
								3D animation
							</label>
							{animationUnavailable && (
								<span role="status">3D unavailable. Rolls are instant.</span>
							)}
							{animationEnabled && tooManyToAnimate && (
								<span>Rolls over {maxAnimatedDice} dice are instant.</span>
							)}
						</div>
						<div className="dialog-footer dice-footer">
							<output className="dice-total" aria-live="polite" aria-atomic="true">
								<span>Total</span>
								<strong>{rolling ? "—" : (result?.total ?? "—")}</strong>
							</output>
							<div className="dice-actions">
								<button
									className="text-button"
									type="button"
									disabled={!result && scene === null}
									onClick={clearRoll}
								>
									Clear
								</button>
								<button className="primary-button" type="submit" disabled={!hasDice || rolling}>
									{rolling ? "Rolling…" : "Roll dice"}
								</button>
							</div>
						</div>
						{result && !rolling && (
							<dl className="dice-results" aria-label="Individual rolls">
								{result.groups.map(({ sides, rolls }) => (
									<div key={sides}>
										<dt>{rolls.length}d{sides}</dt>
										<dd>{rolls.join(", ")}</dd>
									</div>
								))}
							</dl>
						)}
					</form>
				</section>
			)}
		</>
	);
}
