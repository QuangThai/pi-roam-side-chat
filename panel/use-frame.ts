import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import type { PanelProps } from "./props.ts";

type Drag = "move" | "size" | "split";
const arrows: Record<string, [number, number]> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Where the floating frame sits in its container, and the pointer and arrow keys that move or size it and the split. */
export function useFrame({ container, ratio, resize }: PanelProps) {
	const frame = useRef<HTMLDivElement>(null);
	const [rect, setRect] = useState({
		right: 12,
		bottom: 12,
		width: 368,
		height: 512,
	});
	const drag = useRef<{
		x: number;
		y: number;
		apply: (dx: number, dy: number) => void;
	} | null>(null);
	function adjustment(kind: Drag) {
		const box = container.getBoundingClientRect();
		const current = frame.current!.getBoundingClientRect();
		const right = box.right - current.right,
			bottom = box.bottom - current.bottom;
		return (dx: number, dy: number) => {
			if (kind === "split") resize(ratio - (dx * 100) / Math.max(1, box.width));
			else if (kind === "move")
				setRect({
					...rect,
					right: clamp(right - dx, 0, box.width - current.width),
					bottom: clamp(bottom - dy, 0, box.height - current.height),
				});
			else
				setRect({
					...rect,
					width: clamp(current.width - dx, 276, box.width - right),
					height: clamp(current.height - dy, 220, box.height - bottom),
				});
		};
	}
	function handle(kind: Drag) {
		return {
			onPointerDown(e: PointerEvent<HTMLElement>) {
				if (e.button !== 0) return;
				e.preventDefault();
				e.currentTarget.setPointerCapture(e.pointerId);
				drag.current = { x: e.clientX, y: e.clientY, apply: adjustment(kind) };
			},
			onPointerMove(e: PointerEvent<HTMLElement>) {
				const d = drag.current;
				if (d && e.currentTarget.hasPointerCapture(e.pointerId)) d.apply(e.clientX - d.x, e.clientY - d.y);
			},
			onLostPointerCapture() {
				drag.current = null;
			},
			onKeyDown(e: KeyboardEvent<HTMLElement>) {
				const delta = arrows[e.key];
				if (!delta) return;
				e.preventDefault();
				e.stopPropagation();
				adjustment(kind)(delta[0] * 16, delta[1] * 16);
			},
		};
	}
	const reset = () => setRect({ ...rect, right: 12, bottom: 12 });
	return { frame, rect, reset, handle };
}
