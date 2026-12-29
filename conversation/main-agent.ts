import { uuidv7 } from "@earendil-works/pi-roam/v1";
import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type ConversationView, type LiveState, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";

/** How a message reaches a main agent that is working: at its next step, or once its run ends. Idle, both start now. */
export type Delivery = "steer" | "followUp";
export type MainAgent = {
	/** Asked when needed, not followed: a run's updates must not redraw the panel. */
	busy(): boolean;
	/** Sends as the person. Answers a refusal's words, or nothing once sent. The same `id` twice is sent once. */
	send(text: string, delivery: Delivery, id: string): Promise<string | undefined>;
};
export const newSendId = () => uuidv7();

export function useMainAgent({ session, conversation }: MentionWhere): MainAgent {
	const params = session === undefined || conversation === undefined ? undefined : { session, conversation };
	const feed = useHeld(AgentConversation, params, []);
	const can = feed.kind === "ready" ? feed.held.can : undefined;
	const reader = can?.read;
	const sender = can?.send;
	const { run } = useAction(sender);
	return useMemo(
		() => ({
			busy() {
				const view = reader?.view.value as ConversationView | null | undefined;
				return (view?.docs["pi.live"] as LiveState | undefined)?.run !== undefined;
			},
			async send(text, delivery, id) {
				if (!sender) return "You can't send to the main chat here.";
				// No `to`: this goes to the agent even while the person's composer talks to people.
				const result = await run((ctx) => sender.submit({ parts: [text], whenBusy: delivery, requestId: id }, ctx));
				if (result.kind === "failed") return result.error;
				if (result.kind === "busy") return "Still sending. Wait a moment.";
			},
		}),
		[reader, sender, run],
	);
}
