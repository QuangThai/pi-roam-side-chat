import { Tabs } from "@earendil-works/elanor-react";
import { CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef } from "react";
import s from "./panel.module.css";
import type { PanelProps } from "./props.ts";

type Crowding = {
	/** Whether some tabs are out of view. */
	crowded: boolean;
	setCrowded: (crowded: boolean) => void;
};

export function TabStrip({ tabs, tab, close, crowded, setCrowded }: PanelProps & Crowding) {
	const list = useRef<HTMLDivElement>(null);
	const active = useRef<HTMLSpanElement>(null);
	const open = tabs.filter((t) => !t.closed);
	const ids = open.map((t) => t.id).join();
	// The row can overflow because it narrows or because a tab in it grows. Either can move the open tab out of view.
	// biome-ignore lint/correctness/useExhaustiveDependencies: new tabs need observing, and another open tab showing.
	useLayoutEffect(() => {
		const row = list.current!;
		const titles = [...row.querySelectorAll<HTMLElement>("[role=tab]")];
		const observer = new ResizeObserver(() => {
			// A narrow panel draws only the open tab. Under a pixel of overflow is rounding.
			setCrowded(row.scrollWidth - row.clientWidth > 1 || titles.some((title) => !title.offsetWidth));
			active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
		});
		for (const box of [row, ...titles]) observer.observe(box);
		return () => observer.disconnect();
	}, [ids, tab.id, setCrowded]);
	return (
		<>
			<Tabs.List
				ref={list}
				data-single={open.length === 1}
				data-crowded={crowded}
				className={s.tabs}
				aria-label="Side chats"
			>
				{open.map((t) => (
					<span
						key={t.id}
						ref={t.id === tab.id ? active : undefined}
						className={s.tabBox}
						data-active={t.id === tab.id || undefined}
					>
						<Tabs.Tab
							value={t.id}
							className={s.tab}
							title={t.title}
							aria-keyshortcuts="Delete"
							onKeyDown={(e) => {
								if (e.key !== "Delete") return;
								// The focus moves to the composer, which would take this key press as well.
								e.preventDefault();
								close(t.id);
							}}
						>
							<span>{t.title}</span>
							{t.busy && (
								// biome-ignore lint/a11y/useAriaPropsSupportedByRole: the label adds to the tab's own name.
								<span aria-label="Answering" className={s.dot} />
							)}
						</Tabs.Tab>
						<button
							type="button"
							className={s.tabClose}
							tabIndex={-1}
							aria-hidden="true"
							title="Close tab (Delete)"
							onClick={() => close(t.id)}
						>
							<CloseIcon />
						</button>
					</span>
				))}
			</Tabs.List>
			{/* A tab list may hold only tabs, so assistive technology closes the open one here, or any tab with Delete. */}
			<button type="button" className={s.sr} tabIndex={-1} onClick={() => close(tab.id)}>
				Close {tab.title}
			</button>
		</>
	);
}
