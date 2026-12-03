import { floodFill } from "./floodFill";
import type { BrushStroke, FillStroke, Stroke } from "./types";

type DrawingLayer = {
	context: CanvasRenderingContext2D;
	strokes: Stroke[];
};

// Reuse committed pixels while rendering brush drafts, so each move previews only the draft.
const drawingLayers = new WeakMap<HTMLCanvasElement, DrawingLayer>();

export function renderDrawing(
	canvas: HTMLCanvasElement,
	strokes: Stroke[],
	draft: BrushStroke | null,
) {
	const layer = getDrawingLayer(canvas, strokes);
	if (!layer) return;

	const surface = layer.context.canvas;
	if (canvas.width !== surface.width) canvas.width = surface.width;
	if (canvas.height !== surface.height) canvas.height = surface.height;
	const context = canvas.getContext("2d");
	if (!context) return;
	context.globalCompositeOperation = "source-over";
	context.clearRect(0, 0, canvas.width, canvas.height);
	context.drawImage(surface, 0, 0);
	if (draft) drawBrushStroke(context, draft);
}

export function fillDrawing(
	canvas: HTMLCanvasElement,
	strokes: Stroke[],
	fill: FillStroke,
): boolean {
	const layer = getDrawingLayer(canvas, strokes);
	if (!layer || !floodFill(layer.context, fill)) return false;
	layer.strokes = [...strokes, fill];
	return true;
}

function getDrawingLayer(canvas: HTMLCanvasElement, strokes: Stroke[]) {
	const bounds = canvas.getBoundingClientRect();
	const pixelRatio = window.devicePixelRatio || 1;
	const width = Math.round(bounds.width * pixelRatio);
	const height = Math.round(bounds.height * pixelRatio);
	if (!width || !height) return;

	let layer = drawingLayers.get(canvas);
	if (!layer) {
		const surface = document.createElement("canvas");
		const context = surface.getContext("2d", { willReadFrequently: true });
		if (!context) return;
		layer = { context, strokes: [] };
		drawingLayers.set(canvas, layer);
	}

	const { context } = layer;
	const surface = context.canvas;
	if (surface.width !== width || surface.height !== height) {
		surface.width = width;
		surface.height = height;
		layer.strokes = [];
	}
	if (layer.strokes === strokes) return layer;
	if (!layer.strokes.every((stroke, index) => stroke === strokes[index])) {
		context.clearRect(0, 0, width, height);
		layer.strokes = [];
	}
	for (let index = layer.strokes.length; index < strokes.length; index++) {
		const stroke = strokes[index];
		if (stroke.tool === "fill") floodFill(context, stroke);
		else drawBrushStroke(context, stroke);
	}
	layer.strokes = strokes;
	return layer;
}

function drawBrushStroke(context: CanvasRenderingContext2D, stroke: BrushStroke) {
	const first = stroke.points[0];
	if (!first) return;
	const { width, height } = context.canvas;
	context.globalCompositeOperation =
		stroke.tool === "eraser" ? "destination-out" : "source-over";
	context.strokeStyle = stroke.color;
	context.lineWidth = stroke.width * width;
	context.lineCap = "round";
	context.lineJoin = "round";
	context.beginPath();
	context.moveTo(first.x * width, first.y * height);
	if (stroke.points.length === 1)
		context.lineTo(first.x * width + 0.01, first.y * height);
	else
		for (const point of stroke.points.slice(1))
			context.lineTo(point.x * width, point.y * height);
	context.stroke();
}
