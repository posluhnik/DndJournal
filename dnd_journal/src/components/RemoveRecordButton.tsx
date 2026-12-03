import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icons";
import { Modal } from "./Modal";

export function RemoveRecordButton({
	name,
	collection,
	onRemove,
}: {
	name: string;
	collection: "the backpack" | "recipes" | "the shop";
	onRemove: () => void;
}) {
	const buttonRef = useRef<HTMLButtonElement>(null);
	const [confirming, setConfirming] = useState(false);

	useEffect(() => {
		if (confirming) return () => buttonRef.current?.focus();
	}, [confirming]);

	return (
		<>
			<button
				ref={buttonRef}
				className="text-button danger-button remove-record-button"
				type="button"
				onClick={() => setConfirming(true)}
			>
				<Icon name="trash" size={15} />
				Remove
			</button>
			{confirming && (
				<Modal title="Confirm removal" onClose={() => setConfirming(false)}>
					<p className="remove-record-message">Remove “{name}” from {collection}?</p>
					<footer className="dialog-footer">
						<button className="text-button" type="button" autoFocus onClick={() => setConfirming(false)}>
							Cancel
						</button>
						<button className="text-button danger-button" type="button" onClick={onRemove}>
							Remove
						</button>
					</footer>
				</Modal>
			)}
		</>
	);
}
