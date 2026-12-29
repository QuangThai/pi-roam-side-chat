import { useLayoutEffect } from "react";
import type { SideStore } from "../conversation/store.ts";

/** Ctrl+; in this column, or with nothing focused while the page has one composer. */
export function useShortcut(column: HTMLElement | null, visible: boolean, store: SideStore) {
	useLayoutEffect(() => {
		if (!column || !visible) return;
		function shortcut(event: KeyboardEvent) {
			if (
				event.defaultPrevented ||
				event.repeat ||
				event.isComposing ||
				!event.ctrlKey ||
				event.altKey ||
				event.shiftKey ||
				event.metaKey ||
				event.key !== ";"
			)
				return;
			if (!column?.isConnected || !column.clientWidth) return;
			if (
				!column.contains(event.target as Node) &&
				!(event.target === document.body && document.querySelectorAll("[data-side-launch]").length === 1)
			)
				return;
			event.preventDefault();
			store.open();
		}
		document.addEventListener("keydown", shortcut);
		return () => document.removeEventListener("keydown", shortcut);
	}, [column, visible, store]);
}
