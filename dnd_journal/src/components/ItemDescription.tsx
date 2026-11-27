import { useId, useRef } from "react";
import type { PointerEvent } from "react";
import { Icon } from "../Icons";
import "./ItemDescription.css";

export type DescriptionSize = { width: number; height: number };

const resizeSteps: Record<string, DescriptionSize> = {
	ArrowLeft: { width: -16, height: 0 },
	ArrowRight: { width: 16, height: 0 },
	ArrowDown: { width: 0, height: -16 },
	ArrowUp: { width: 0, height: 16 },
};

export function ItemDescription({
	name,
	notes,
	hidden,
	size,
	onResize,
	onToggle,
}: {
	name: string;
	notes: string;
	hidden: boolean;
	size: DescriptionSize;
	onResize: (size: DescriptionSize) => void;
	onToggle: () => void;
}) {
	const descriptionId = useId();
	const panelRef = useRef<HTMLElement>(null);
	const drag = useRef<{ pointer: number; x: number; y: number; size: DescriptionSize } | null>(null);

	function resize(width: number, height: number) {
		const panel = panelRef.current;
		if (!panel) return;
		const { maxWidth, maxHeight } = getComputedStyle(panel);
		onResize({
			width: Math.min(Math.max(200, width), parseFloat(maxWidth)),
			height: Math.min(Math.max(96, height), parseFloat(maxHeight)),
		});
	}

	function startResize(event: PointerEvent<HTMLButtonElement>) {
		if (event.button !== 0 || !panelRef.current) return;
		const { width, height } = panelRef.current.getBoundingClientRect();
		drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, size: { width, height } };
		event.currentTarget.setPointerCapture(event.pointerId);
	}

	function moveResize(event: PointerEvent<HTMLButtonElement>) {
		const start = drag.current;
		if (start?.pointer !== event.pointerId) return;
		resize(start.size.width + event.clientX - start.x, start.size.height + start.y - event.clientY);
	}

	return (
		<aside
			ref={panelRef}
			className={`item-description${hidden ? " is-collapsed" : ""}`}
			aria-label="Item description"
			style={hidden ? undefined : size}
		>
			<header className="item-description__header">
				{!hidden && <h2 title={name}>{name}</h2>}
				<button
					className="item-description__toggle"
					type="button"
					aria-expanded={!hidden}
					aria-controls={descriptionId}
					onClick={onToggle}
				>
					{hidden ? "Show description" : "Hide"}
				</button>
				{!hidden && (
					<button
						className="icon-button item-description__resize"
						type="button"
						aria-label="Resize description with the arrow keys"
						title="Drag or use the arrow keys to resize"
						onPointerDown={startResize}
						onPointerMove={moveResize}
						onLostPointerCapture={() => { drag.current = null; }}
						onKeyDown={(event) => {
							const step = resizeSteps[event.key];
							const current = panelRef.current?.getBoundingClientRect();
							if (!step || !current) return;
							event.preventDefault();
							resize(current.width + step.width, current.height + step.height);
						}}
					>
						<Icon name="expand" size={14} />
					</button>
				)}
			</header>
			<div
				id={descriptionId}
				className={`item-description__body${notes ? "" : " is-empty"}`}
				hidden={hidden}
				tabIndex={0}
			>
				{notes || "No description recorded."}
			</div>
		</aside>
	);
}
