import { Tabs } from "@earendil-works/elanor-react";
import { CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef } from "react";
import message from "./message.module.css";
import s from "./panel.module.css";
import type { PanelProps } from "./props.ts";

export function TabStrip({ tabs, tab, layout, close }: PanelProps) {
	const active = useRef<HTMLButtonElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another tab or layout moves the active tab out of view.
	useLayoutEffect(() => {
		active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [tab.id, layout]);
	return (
		<Tabs.List data-single={tabs.filter((t) => !t.closed).length === 1} className={s.tabs} aria-label="Side chats">
			{tabs
				.filter((t) => !t.closed)
				.map((t) => (
					<span key={t.id} className={s.tabBox} data-active={t.id === tab.id || undefined}>
						<Tabs.Tab
							value={t.id}
							ref={t.id === tab.id ? active : undefined}
							className={s.tab}
							title={t.title}
							onKeyDown={(e) => {
								if (e.key === "Delete") close(t.id);
							}}
						>
							<span>{t.title}</span>
							{t.busy && (
								// biome-ignore lint/a11y/useAriaPropsSupportedByRole: the label adds to the tab's own name.
								<span aria-label="Answering" className={message.wait}>
									•
								</span>
							)}
						</Tabs.Tab>
						<button
							type="button"
							className={s.tabClose}
							tabIndex={-1}
							title="Close tab (Delete)"
							aria-label={`Close ${t.title}`}
							onClick={() => close(t.id)}
						>
							<CloseIcon />
						</button>
					</span>
				))}
		</Tabs.List>
	);
}
