import { IconButton } from "@earendil-works/elanor-react";
import { ArrowUpwardIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef, useState } from "react";
import { Action } from "./action.tsx";
import s from "./composer.module.css";
import { AddExcerpt, Excerpt } from "./excerpt.tsx";
import type { PanelProps } from "./props.ts";
import { HandOff } from "./send-to-main.tsx";

/** Pi's own test for a touch screen (transcript/touch.ts). */
export const isTouch = () => matchMedia("(pointer: coarse)").matches;

// Mirror only the visible model label. The worker still resolves the authorized model.
function ModelLabel({ column }: { column: HTMLElement }) {
	const [name, setName] = useState("");
	useLayoutEffect(() => {
		const footer = column.querySelector("[data-main-foot] [data-composer-footer]");
		if (!footer) return;
		const read = () => {
			const label =
				footer.querySelector("[data-providers-name]") ?? footer.querySelector("[data-providers-model-trigger]");
			// Not innerText: it is empty while the full-width panel hides the main chat.
			setName(label?.textContent?.trim() ?? "");
		};
		read();
		const observer = new MutationObserver(read);
		observer.observe(footer, { childList: true, subtree: true, characterData: true });
		return () => observer.disconnect();
	}, [column]);
	return (
		<span className={s.model} title={name ? `Same model as main chat: ${name}` : "Uses the main chat model"}>
			{name || "Same as main"}
		</span>
	);
}

/** `onSend` runs just before a question goes. */
export function Composer({ onSend, ...p }: PanelProps & { onSend(): void }) {
	const { tab } = p;
	const input = useRef<HTMLTextAreaElement>(null);
	const answered = !tab.busy && tab.turns.some((turn) => turn.role === "assistant" && turn.content.trim());
	const canSend = !!(tab.draft.trim() || tab.excerpts.length);
	// biome-ignore lint/correctness/useExhaustiveDependencies: focusKey asks for the focus again.
	useLayoutEffect(() => {
		// On a touch screen focus raises the keyboard, over the answer someone came to read.
		if (!(isTouch() && tab.turns.length)) input.current?.focus({ preventScroll: true });
	}, [p.focusKey]);
	function submit() {
		if (tab.busy || !canSend) return;
		onSend();
		p.send();
		input.current?.focus();
	}
	return (
		<div className={s.composer}>
			{!!tab.excerpts.length && (
				<div className={s.excerpts}>
					{tab.excerpts.map((text, i) => (
						<Excerpt
							// biome-ignore lint/suspicious/noArrayIndexKey: excerpts are plain strings and may repeat.
							key={i}
							text={text}
							remove={() => {
								p.removeExcerpt(i);
								input.current?.focus();
							}}
						/>
					))}
				</div>
			)}
			<div className={s.controls}>
				<textarea
					rows={1}
					ref={input}
					value={tab.draft}
					aria-label="Side chat question"
					placeholder={tab.turns.length ? "Follow up…" : "Ask a quick question"}
					onChange={(e) => p.setDraft(e.target.value)}
					onKeyDown={(e) => {
						if (e.nativeEvent.isComposing || e.keyCode === 229) return;
						// As in the main chat, Enter on a touch keyboard adds a line.
						if (e.key === "Enter" && !e.shiftKey && !isTouch()) {
							e.preventDefault();
							e.stopPropagation();
							if (!e.repeat) submit();
						}
					}}
				/>
				<AddExcerpt add={p.addExcerpt} question={input} />
				<ModelLabel column={p.container} />
				<span className={s.handoff}>{answered && <HandOff main={p.main} tab={tab} onSent={p.sentToMain} />}</span>
				{tab.busy ? (
					<Action
						label="Stop"
						run={() => {
							p.stop();
							input.current?.focus();
						}}
					>
						<svg className={s.stop} viewBox="0 0 8 8" fill="currentColor" aria-hidden="true">
							<rect width="8" height="8" rx="1.5" />
						</svg>
					</Action>
				) : (
					<IconButton
						title="Send"
						aria-label="Send"
						hierarchy={canSend ? "primary" : "tertiary"}
						disabled={!canSend}
						onClick={submit}
					>
						<ArrowUpwardIcon />
					</IconButton>
				)}
			</div>
		</div>
	);
}
