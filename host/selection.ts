import { useLayoutEffect, useState } from "react";

/** The text selected in the column's transcript, and where a button for it goes. */
export function useTranscriptSelection(column: HTMLElement | null, visible: boolean) {
	const [selection, setSelection] = useState<{ text: string; x: number; y: number } | null>(null);
	useLayoutEffect(() => {
		if (!column || !visible) return;
		function selected() {
			const selection = window.getSelection();
			const transcript = column?.querySelector(":scope > [data-transcript]");
			if (
				!selection?.rangeCount ||
				selection.isCollapsed ||
				!transcript?.contains(selection.getRangeAt(0).commonAncestorContainer)
			)
				return setSelection(null);
			const rect = selection.getRangeAt(0).getBoundingClientRect();
			setSelection({
				text: selection.toString(),
				x: Math.max(6, Math.min(innerWidth - 160, rect.left)),
				y: Math.max(4, rect.top - 38),
			});
		}
		document.addEventListener("selectionchange", selected);
		return () => document.removeEventListener("selectionchange", selected);
	}, [column, visible]);
	return [selection, setSelection] as const;
}
