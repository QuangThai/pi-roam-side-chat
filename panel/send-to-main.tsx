import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import { CheckIcon, Popover, ReplyIcon, SmartToyIcon, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react";
import { handoffContext, handoffText } from "../conversation/handoff.ts";
import { type Delivery, type MainAgent, newSendId } from "../conversation/main-agent.ts";
import type { Tab } from "../conversation/types.ts";
import s from "./send-to-main.module.css";

type Sent = "Sent" | "Queued";

/** Nothing reaches the main chat before the person has seen the text and pressed Send or Queue. */
function Confirm({
	main,
	title,
	label,
	initial,
	context: readContext,
	compose = (text) => text,
	align,
	onSent,
	trigger,
}: {
	main: MainAgent;
	title: string;
	/** The field's name. */
	label: string;
	initial: string;
	/** Sent along, shown but not edited. Read as the popover opens, so what was shown is what goes. */
	context?: () => string;
	compose?: (text: string, context: string) => string;
	align: "start" | "end";
	onSent?: () => void;
	trigger: (sent: Sent | undefined) => { button: ReactElement; content: ReactNode };
}) {
	const popup = usePopup();
	const [text, setText] = useState("");
	const [context, setContext] = useState<string>();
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
		const body = compose(text, context ?? "");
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
		onSent?.();
	}
	const { button, content } = trigger(sent);
	return (
		<Popover.Root
			popup={{
				...popup,
				onOpenChange: (open) => {
					if (open) {
						setText(initial);
						setContext(readContext?.());
						setBusy(main.busy());
						setError(undefined);
					}
					popup.onOpenChange(open);
				},
			}}
			modal
		>
			<Popover.Trigger render={button}>{content}</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner
					side="top"
					align={align}
					alignOffset={align === "end" ? -40 : 0}
					sideOffset={10}
					collisionPadding={8}
					collisionAvoidance={{ align: "shift" }}
				>
					<Popover.Popup className={s.popup}>
						<Popover.Title>{title}</Popover.Title>
						<TextArea
							rows={context === undefined ? 7 : 3}
							className={s.text}
							value={text}
							disabled={sending}
							onChange={(e) => setText(e.target.value)}
							aria-label={label}
						/>
						{context !== undefined && (
							<details className={s.context}>
								<summary>Includes this side chat</summary>
								{/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it. */}
								<pre tabIndex={0}>{context}</pre>
							</details>
						)}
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

/** One answer, as it is or edited. */
export function SendAnswer({ main, text, onSent }: { main: MainAgent; text: string; onSent: () => void }) {
	return (
		<Confirm
			main={main}
			title="Send to main chat"
			label="Message to the main chat"
			initial={text}
			align="start"
			onSent={onSent}
			trigger={(sent) => ({
				button: (
					<IconButton
						hierarchy="tertiary"
						title={sent ?? "Send to main chat"}
						aria-label={sent ?? "Send to main chat"}
					/>
				),
				content: sent ? <CheckIcon /> : <ReplyIcon />,
			})}
		/>
	);
}

/** The whole side chat, with what the main agent should do about it. An unsent draft is that request. */
export function HandOff({ main, tab, onSent }: { main: MainAgent; tab: Tab; onSent: (tab: Tab) => void }) {
	return (
		<Confirm
			main={main}
			title="Hand off to main agent"
			label="What the main agent should do"
			initial={tab.draft.trim() || "Implement what we settled on in this side chat."}
			align="end"
			context={() => handoffContext(tab.turns, tab.excerpts)}
			compose={handoffText}
			onSent={() => onSent(tab)}
			trigger={(sent) => ({
				button: <Button hierarchy="tertiary" title="Hand off to main agent" />,
				content: (
					<>
						{sent ? <CheckIcon /> : <SmartToyIcon />}
						{sent ?? "Hand off"}
					</>
				),
			})}
		/>
	);
}
