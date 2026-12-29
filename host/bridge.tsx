import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { usePaneShown } from "@earendil-works/pi-roam/v1/web/layout";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useMainAgent } from "../conversation/main-agent.ts";
import type { Tab } from "../conversation/types.ts";
import { useSideStore } from "../conversation/use-side-store.ts";
import { isTouch } from "../panel/composer.tsx";
import { Panel } from "../panel/panel.tsx";
import { useColumn, useColumnLayout, useColumnWidth } from "./column.ts";
import s from "./host.module.css";
import { useMenuRequest } from "./menu.tsx";
import { useTranscriptSelection } from "./selection.ts";
import { useShortcut } from "./shortcut.ts";
import { useSlash } from "./slash.tsx";

/** One per composer: ties Pi's column, commands, menu and selection to the side chat and draws its panel there. */
export function Bridge({ where, focus, identity }: ComposerButtonProps & { identity: string }) {
	const button = useRef<HTMLSpanElement>(null);
	const visible = usePaneShown();
	const column = useColumn(button, String(where.conversation), visible);
	const store = useSideStore(where, identity);
	const state = useSyncExternalStore(store.subscribe, store.get);
	const tab = state.tabs.find((t) => t.id === state.active);
	useMenuRequest(String(where.session), String(where.conversation), visible && !!column, store.open);
	const main = useMainAgent(where);
	useSlash((question) => {
		if (!visible || !column?.isConnected) return false;
		store.open(question);
		return true;
	});
	const columnWidth = useColumnWidth(column);
	const narrow = columnWidth < 740;
	const layout = narrow && state.layout === "split" ? "expanded" : state.layout;
	const width = column
		? Math.min(100 - 31000 / Math.max(740, columnWidth), Math.max(state.ratio, 32000 / Math.max(740, columnWidth)))
		: state.ratio;
	const returning = useRef(false);
	const hide = () => {
		store.hide();
		returning.current = true;
	};
	useShortcut(column, visible, store);
	useColumnLayout(column, state.shown, layout, width);
	// After the layout is off: full width hides the main composer, and a hidden one takes no focus.
	useLayoutEffect(() => {
		if (state.shown || !returning.current) return;
		returning.current = false;
		// On a touch screen focus would raise the keyboard over the main chat.
		if (!isTouch()) focus();
	}, [state.shown, focus]);
	const [selection, setSelection] = useTranscriptSelection(column, visible);
	function sentToMain(handedOff?: Tab) {
		if (handedOff) store.clearDraft(handedOff);
		// Full width covers the main chat, where the message just went.
		if (layout === "expanded") hide();
	}
	// One function for the panel's life, so that a keystroke doesn't redraw every message that holds it.
	const latest = useRef(sentToMain);
	useLayoutEffect(() => {
		latest.current = sentToMain;
	});
	const onSentToMain = useCallback((handedOff?: Tab) => latest.current(handedOff), []);
	return (
		<>
			<span hidden data-side-launch="" ref={button} className={s.anchor} />
			{selection &&
				visible &&
				createPortal(
					<button
						className={s.ask}
						type="button"
						style={{ left: selection.x, top: selection.y }}
						onPointerDown={(e) => e.preventDefault()}
						onClick={() => {
							store.open();
							store.addExcerpt(selection.text);
							window.getSelection()?.removeAllRanges();
							setSelection(null);
						}}
					>
						Ask in side chat
					</button>,
					document.body,
				)}
			{column &&
				state.shown &&
				tab &&
				createPortal(
					// biome-ignore lint/a11y/noStaticElementInteractions: keeps the panel's events from Pi's column; nothing to operate.
					<div
						className={s.host}
						data-side-host=""
						onKeyDown={(e) => {
							if (!(e.ctrlKey && e.key === ";")) e.stopPropagation();
						}}
						onPaste={(e) => e.stopPropagation()}
						onClick={(e) => e.stopPropagation()}
					>
						<Panel
							tab={tab}
							tabs={state.tabs}
							layout={layout}
							container={column}
							focusKey={state.focusKey}
							ratio={width}
							float={state.float}
							narrow={narrow}
							resize={store.resize}
							setFloat={store.setFloat}
							setLayout={(next) => {
								if (narrow && next === "split" && layout === "expanded") hide();
								else store.setLayout(next);
							}}
							select={store.select}
							close={(key) => {
								store.close(key);
								returning.current = !store.get().shown;
							}}
							create={store.create}
							hide={hide}
							setDraft={store.setDraft}
							addExcerpt={store.addExcerpt}
							removeExcerpt={store.removeExcerpt}
							send={store.send}
							stop={store.stop}
							retry={store.retry}
							saveScroll={store.saveScroll}
							main={main}
							sentToMain={onSentToMain}
						/>
					</div>,
					column,
				)}
		</>
	);
}
