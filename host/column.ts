import { type RefObject, useLayoutEffect, useState } from "react";
import type { Layout } from "../conversation/types.ts";
import { isTouch } from "../panel/composer.tsx";
import s from "./host.module.css";

// Coding and standalone sessions both place a transcript beside a dock in a shared column.
// Never portal outside this composer's conversation (e.g. into another split pane).
function findColumn(node: HTMLElement, key: string) {
	for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
		const region = parent.querySelector<HTMLElement>(":scope > [data-transcript]");
		if (region) return region.dataset.transcript === key ? parent : null;
	}
	return null;
}
export function useColumn(button: RefObject<HTMLSpanElement | null>, key: string, visible: boolean) {
	const [column, set] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		const node = button.current;
		if (!node || !visible) return;
		const locate = () => {
			const next = findColumn(node, key);
			set(next);
			return next;
		};
		if (locate()) return;
		const observer = new MutationObserver(() => {
			if (locate()) observer.disconnect();
		});
		observer.observe(node.closest("[data-main-foot]")?.parentElement?.parentElement?.parentElement ?? node, {
			childList: true,
			subtree: true,
		});
		return () => observer.disconnect();
	}, [button, key, visible]);
	return column;
}

export function useColumnWidth(column: HTMLElement | null) {
	const [columnWidth, setColumnWidth] = useState(1000);
	useLayoutEffect(() => {
		if (!column) return;
		const measure = () => setColumnWidth(column.clientWidth);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(column);
		return () => observer.disconnect();
	}, [column]);
	return columnWidth;
}

/** Make room in the column for the panel, `width` percent of it beside the transcript. */
export function useColumnLayout(column: HTMLElement | null, shown: boolean, layout: Layout, width: number) {
	useLayoutEffect(() => {
		if (!column || !shown) return;
		column.classList.add(s.column);
		return () => {
			column.classList.remove(s.column);
			delete column.dataset.sideLayout;
			column.style.removeProperty("--side-width");
		};
	}, [column, shown]);
	// Changed in place: taking the layout off first would draw the panel at full width for a moment and move its scroll.
	useLayoutEffect(() => {
		if (!column || !shown) return;
		column.dataset.sideLayout = layout;
		if (layout === "split") column.style.setProperty("--side-width", `${width}%`);
		else column.style.removeProperty("--side-width");
	}, [column, shown, layout, width]);
}

/** Focus the main composer once the panel is gone, if `returning`. Call after `useColumnLayout`: full width hides it. */
export function useReturnFocus(returning: RefObject<boolean>, shown: boolean, focus: () => void) {
	useLayoutEffect(() => {
		if (shown || !returning.current) return;
		returning.current = false;
		// On a touch screen focus would raise the keyboard over the main chat.
		if (!isTouch()) focus();
	}, [returning, shown, focus]);
}
