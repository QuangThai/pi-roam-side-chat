import { Tabs } from "@earendil-works/elanor-react";
import { AddIcon, CloseIcon, DockToRightIcon, OpenInFullIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Action } from "./action.tsx";
import { ChatMenu } from "./chat-menu.tsx";
import s from "./panel.module.css";
import type { PanelProps } from "./props.ts";
import { TabStrip } from "./tab-strip.tsx";
import { Thread } from "./thread.tsx";
import { useFrame } from "./use-frame.ts";

/** Pi exports no icon for a floating window. This is Material's picture-in-picture. */
function FloatIcon() {
	return (
		<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
			<path d="M19 11h-8v6h8v-6zm4 8V5c0-1.1-.9-2-2-2H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 0H3V5h18v14z" />
		</svg>
	);
}

export function Panel(p: PanelProps) {
	const { tab, layout, container, float: rect } = p;
	const mini = layout === "mini";
	const grow = layout === "split" || (p.narrow && mini);
	const { frame, reset, handle } = useFrame(p);
	const [crowded, setCrowded] = useState(false);
	return (
		// biome-ignore lint/a11y/useSemanticElements: a landmark already, as <aside> would be.
		<div
			ref={frame}
			className={s.frame}
			aria-label="Side chat"
			role="complementary"
			data-layout={layout}
			style={
				mini
					? {
							width: rect.width,
							height: rect.height,
							right: `clamp(0px, ${rect.right}px, 100% - ${rect.width}px)`,
							bottom: `clamp(0px, ${rect.bottom}px, 100% - ${rect.height}px)`,
						}
					: undefined
			}
			onKeyDown={(e) => {
				if (
					e.key === "Escape" &&
					!e.defaultPrevented &&
					!e.nativeEvent.isComposing &&
					e.currentTarget.contains(e.target as Node)
				) {
					e.preventDefault();
					e.stopPropagation();
					if (layout === "expanded") p.setLayout("split");
					else p.hide();
				}
			}}
		>
			{layout === "split" && (
				// biome-ignore lint/a11y/useSemanticElements: a handle to drag; <hr> is only a line.
				<div
					role="separator"
					tabIndex={0}
					aria-label="Resize side chat"
					aria-orientation="vertical"
					aria-valuemin={25}
					aria-valuemax={75}
					aria-valuenow={Math.round(p.ratio)}
					className={s.divider}
					{...handle("split")}
				/>
			)}
			{mini && (
				// biome-ignore lint/a11y/useSemanticElements: a handle to drag; <hr> is only a line.
				<div
					role="separator"
					tabIndex={0}
					title="Resize with arrow keys"
					aria-label="Resize floating chat"
					aria-valuenow={rect.width}
					aria-valuemax={Math.max(rect.width, container.clientWidth)}
					className={s.corner}
					{...handle("size")}
				/>
			)}
			<Tabs.Root
				className={s.root}
				value={tab.id}
				onValueChange={(value) => {
					if (typeof value === "string" && value !== tab.id) p.select(value);
				}}
			>
				<header className={s.bar}>
					{mini && (
						<button
							type="button"
							className={s.grip}
							title="Move with arrow keys or drag; activate to reset position"
							onClick={(e) => {
								if (e.detail === 0) reset();
							}}
							aria-label="Move floating chat"
							{...handle("move")}
						>
							⠿
						</button>
					)}
					<TabStrip {...p} crowded={crowded} setCrowded={setCrowded} />
					<Action label="New side chat" run={p.create}>
						<AddIcon />
					</Action>
					<span className={s.space} />
					<ChatMenu {...p} crowded={crowded} />
					{!mini && (
						<Action label="Minimize to floating window" run={() => p.setLayout("mini")}>
							<FloatIcon />
						</Action>
					)}
					{/* One button in both states, so a touch screen, where the composer takes no focus, keeps it here. With no room to split, X alone leaves full width. */}
					{!(p.narrow && layout === "expanded") && (
						<Action
							label={grow ? "Expand to full width" : mini ? "Restore split view" : "Show session"}
							run={() => p.setLayout(layout === "split" ? "expanded" : "split")}
						>
							{grow ? <OpenInFullIcon /> : <DockToRightIcon />}
						</Action>
					)}
					<Action label="Hide side chat" run={p.hide}>
						<CloseIcon />
					</Action>
				</header>
				<Tabs.Panel className={s.body} value={tab.id} key={tab.id}>
					<Thread {...p} />
				</Tabs.Panel>
			</Tabs.Root>
		</div>
	);
}
