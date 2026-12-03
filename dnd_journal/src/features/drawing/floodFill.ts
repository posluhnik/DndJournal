import { isFillColor, type FillStroke } from "./types";

export function floodFill(
	context: CanvasRenderingContext2D,
	{ color, point }: FillStroke,
): boolean {
	const { width, height } = context.canvas;
	const x = Math.min(width - 1, Math.max(0, Math.floor(point.x * width)));
	const y = Math.min(height - 1, Math.max(0, Math.floor(point.y * height)));
	if (!width || !height || !Number.isFinite(x + y)) return false;
	if (!isFillColor(color)) return false;

	const rgb = Number.parseInt(color.slice(1), 16);
	const rgba = Uint8Array.of(rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255);
	const replacement = new Uint32Array(rgba.buffer)[0];
	const image = context.getImageData(0, 0, width, height);
	const pixels = new Uint32Array(
		image.data.buffer,
		image.data.byteOffset,
		width * height,
	);
	const start = y * width + x;
	const target = pixels[start];
	if (target === replacement) return false;

	const seeds = [start];
	// Each seed expands to a horizontal run. Queue one seed per matching run above and below.
	function queueRuns(left: number, right: number) {
		let inRun = false;
		for (let index = left; index < right; index++) {
			const matches = pixels[index] === target;
			if (matches && !inRun) seeds.push(index);
			inRun = matches;
		}
	}

	while (seeds.length) {
		const seed = seeds.pop()!;
		if (pixels[seed] !== target) continue;
		const rowStart = seed - (seed % width);
		const rowEnd = rowStart + width;
		let left = seed;
		let right = seed + 1;
		while (left > rowStart && pixels[left - 1] === target) left--;
		while (right < rowEnd && pixels[right] === target) right++;
		pixels.fill(replacement, left, right);
		if (rowStart > 0) queueRuns(left - width, right - width);
		if (rowEnd < pixels.length) queueRuns(left + width, right + width);
	}
	context.putImageData(image, 0, 0);
	return true;
}
