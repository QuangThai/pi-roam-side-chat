import { Button, TextArea } from "@earendil-works/elanor-react";
import { CheckIcon, Popover, SmartToyIcon, usePopup } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { handoffContext, handoffText } from "../conversation/handoff.ts";
import { type Delivery, type MainAgent, newSendId } from "../conversation/main-agent.ts";
import type { Tab } from "../conversation/types.ts";
import s from "./hand-off.module.css";

type Sent = "Sent" | "Queued";

/**
 * The whole side chat, with what the main agent should do about it. An unsent draft is that request.
 * Nothing reaches the main chat before the person has seen the text and pressed Send or Queue.
 */
export function HandOff({ main, tab, onSent }: { main: MainAgent; tab: Tab; onSent: (tab: Tab) => void }) {
	const popup = usePopup();
	const [text, setText] = useState("");
	// Read as the popover opens, so what was shown is what goes.
	const [context, setContext] = useState("");
	const [busy, setBusy] = useState(false);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState<string>();
	const [sent, setSent] = useState<Sent>();
	const attempt = useRef({ body: "", id: "" });
	useEffect(() => {
		if (!sent) return;
		const timer = setTimeout(() => setSent(undefined), 2500);
		return () => clearTimeout(timer);
	}, [sent]);

	async function send(delivery: Delivery) {
		const working = main.busy();
		// A run began while this was open: "Send" would now interrupt it, so let the person choose.
		if (working && !busy) {
			setBusy(true);
			return;
		}
		const body = handoffText(text, context);
		// Pressing again after a lost connection must not send the same text twice.
		if (attempt.current.body !== body) attempt.current = { body, id: newSendId() };
		setSending(true);
		setError(undefined);
		const failure = await main.send(body, delivery, attempt.current.id);
		setSending(false);
		if (failure) {
			setError(failure);
			return;
		}
		attempt.current = { body: "", id: "" };
		setSent(working && delivery === "followUp" ? "Queued" : "Sent");
		popup.onOpenChange(false);
		onSent(tab);
	}
	return (
		<Popover.Root
			popup={{
				...popup,
				onOpenChange: (open) => {
					if (open) {
						setText(tab.draft.trim() || "Implement what we settled on in this side chat.");
						setContext(handoffContext(tab.turns, tab.excerpts));
						setBusy(main.busy());
						setError(undefined);
					}
					popup.onOpenChange(open);
				},
			}}
			modal
		>
			<Popover.Trigger render={<Button hierarchy="tertiary" title="Hand off to main agent" />}>
				{sent ? <CheckIcon /> : <SmartToyIcon />}
				{sent ?? "Hand off"}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner
					side="top"
					align="end"
					alignOffset={-40}
					sideOffset={10}
					collisionPadding={8}
					collisionAvoidance={{ align: "shift" }}
				>
					<Popover.Popup className={s.popup}>
						<Popover.Title>Hand off to main agent</Popover.Title>
						<TextArea
							rows={3}
							className={s.text}
							value={text}
							disabled={sending}
							onChange={(e) => setText(e.target.value)}
							aria-label="What the main agent should do"
						/>
						<details className={s.context}>
							<summary>Includes this side chat</summary>
							{/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it. */}
							<pre tabIndex={0}>{context}</pre>
						</details>
						{busy && (
							<p className={s.note}>
								The main agent is working. Queue this for when it finishes, or send it now.
							</p>
						)}
						{error && (
							<p className={s.error} role="alert">
								{error}
							</p>
						)}
						<div className={s.row}>
							<Button hierarchy="tertiary" disabled={sending} onClick={() => popup.onOpenChange(false)}>
								Cancel
							</Button>
							{busy && (
								<Button
									hierarchy="secondary"
									disabled={sending || !text.trim()}
									onClick={() => void send("steer")}
								>
									Send now
								</Button>
							)}
							<Button disabled={sending || !text.trim()} onClick={() => void send(busy ? "followUp" : "steer")}>
								{busy ? "Queue" : "Send"}
							</Button>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
