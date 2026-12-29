import { Tabs } from "@earendil-works/elanor-react";
import { CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef } from "react";
import s from "./panel.module.css";
import type { PanelProps } from "./props.ts";

export function TabStrip({ tabs, tab, layout, ratio, close }: PanelProps) {
	const active = useRef<HTMLSpanElement>(null);
	const open = tabs.filter((t) => !t.closed);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each of these can move the active tab out of view.
	useLayoutEffect(() => {
		active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [tab.id, tab.title, layout, ratio, open.length]);
	return (
		<>
			<Tabs.List data-single={open.length === 1} className={s.tabs} aria-label="Side chats">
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
