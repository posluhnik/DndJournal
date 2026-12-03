type BrushTool = "pen" | "eraser";
export type DrawingTool = BrushTool | "fill";
export type Point = { x: number; y: number };
export type BrushStroke = {
	tool: BrushTool;
	width: number;
	color: string;
	points: Point[];
};
export type FillStroke = {
	tool: "fill";
	color: string;
	point: Point;
};
export type Stroke = BrushStroke | FillStroke;

export function isFillColor(value: unknown): value is string {
	return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export type DrawingHistory = {
	past: Stroke[][];
	present: Stroke[];
	future: Stroke[][];
};
