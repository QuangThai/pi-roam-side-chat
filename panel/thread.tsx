import { Button } from "@earendil-works/elanor-react";
import { ArrowDownwardIcon, ChatBubbleIcon, PageConnection, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { canContinue } from "../conversation/store.ts";
import type { Place } from "../conversation/types.ts";
import { Action } from "./action.tsx";
import { Composer } from "./composer.tsx";
import { Message, Waiting } from "./message.tsx";
import type { PanelProps } from "./props.ts";
import s from "./thread.module.css";

const pieces = (el: HTMLElement) =>
	el.querySelectorAll("article :is(p, li, tr, pre, h2, h3, h4, h5, h6), article > div[dir]");
/** The piece of text at the top of the view. Unlike an offset, it is the same place at any width. */
function placeOf(el: HTMLElement): Place | undefined {
	const start = el.getBoundingClientRect().top;
	for (const [index, node] of pieces(el).entries()) {
		const { top, bottom } = node.getBoundingClientRect();
		if (bottom > start) return { index, top: top - start };
	}
}
function returnTo(el: HTMLElement, { index, top }: Place) {
	const node = pieces(el)[index];
	const moved = node ? node.getBoundingClientRect().top - el.getBoundingClientRect().top - top : 0;
	// Setting even the same position would cut a smooth scroll short.
	if (Math.abs(moved) >= 1) el.scrollTop += moved;
}

export function Thread(p: PanelProps) {
	const { tab } = p;
	const viewport = useRef<HTMLDivElement>(null);
	const follow = useRef(true);
	const top = useRef(0);
	const width = useRef(0);
	const [away, setAway] = useState(false);
	const [initial] = useState(tab.scroll);
	const place = useRef(initial);
	const last = tab.turns.at(-1);
	const reopen = p.tabs.filter((t) => t.closed).at(-1);
	const resume = canContinue(tab);
	const connection = useRegistry(PageConnection);
	const offline = tab.busy && connection !== undefined && connection !== "connected";
	const { retry } = p;
	const bottom = useCallback(() => {
		const el = viewport.current;
		if (el) {
			follow.current = true;
			el.scrollTop = el.scrollHeight;
			setAway(false);
		}
	}, []);
	const again = useCallback(() => {
		bottom();
		retry();
	}, [bottom, retry]);
	useLayoutEffect(() => {
		const el = viewport.current!;
		if (initial) returnTo(el, initial);
		else el.scrollTop = el.scrollHeight;
		follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 36;
		setAway(!follow.current);
		width.current = el.clientWidth;
		const observer = new ResizeObserver(() => {
			if (follow.current) el.scrollTop = el.scrollHeight;
			// Text above wrapped anew or grew: put what the reader had at the top back there.
			else if (place.current) returnTo(el, place.current);
			width.current = el.clientWidth;
			top.current = el.scrollTop;
		});
		observer.observe(el);
		observer.observe(el.firstElementChild!);
		return () => observer.disconnect();
	}, [initial]);
	return (
		<>
			{/* biome-ignore lint/a11y/useSemanticElements: a labelled region already, as <section> would be. */}
			<div
				className={s.history}
				ref={viewport}
				// biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it.
				tabIndex={0}
				role="region"
				aria-label="Side chat messages"
				onScroll={(e) => {
					const el = e.currentTarget;
					// Between a new width and the observer below, the position is the browser's, not the reader's.
					if (el.clientWidth !== width.current) return;
					// Text that grew also leaves the end behind. Only the reader moving up stops following it.
					if (el.scrollHeight - el.clientHeight - el.scrollTop < 36) follow.current = true;
					else if (el.scrollTop < top.current) follow.current = false;
					place.current = follow.current ? undefined : placeOf(el);
					top.current = el.scrollTop;
					setAway(!follow.current);
					p.saveScroll(tab.id, place.current);
				}}
			>
				<div className={s.thread}>
					{!last && !tab.busy && (
						<div className={s.empty}>
							<ChatBubbleIcon />
							<strong>Ask about this conversation</strong>
							<p>Nothing here goes to the main chat until you send it.</p>
							{reopen && (
								<button type="button" title={reopen.title} onClick={() => p.select(reopen.id)}>
									Reopen “{reopen.title}”
								</button>
							)}
						</div>
					)}
					{tab.turns.map((turn) => (
						<Message
							key={turn.id}
							turn={turn}
							writing={turn === last && tab.busy}
							main={p.main}
							onSent={p.sentToMain}
							onContinue={resume && turn === last ? again : undefined}
						/>
					))}
					{tab.busy && last?.role !== "assistant" && <Waiting />}
				</div>
			</div>
			{/* biome-ignore lint/a11y/useSemanticElements: <output> is for a form's result. */}
			<div role="status" className={s.sr}>
				{offline
					? "Reconnecting…"
					: tab.busy
						? "Answering…"
						: last?.stopped
							? "Stopped"
							: last?.role === "assistant" && !tab.error
								? "Response complete"
								: ""}
			</div>
			<div className={s.dock}>
				{away && (
					<div className={s.latest}>
						<Action label="Jump to latest" run={bottom}>
							<ArrowDownwardIcon />
						</Action>
					</div>
				)}
				{offline && <p className={s.offline}>Reconnecting…</p>}
				{tab.error && (
					<div className={s.error} role="alert">
						<span>{tab.error}</span>
						{!resume && !last?.cut && !tab.mustEdit && (
							<Button hierarchy="secondary" disabled={tab.busy} onClick={again}>
								Retry
							</Button>
						)}
					</div>
				)}
				<Composer {...p} onSend={bottom} />
			</div>
		</>
	);
}
