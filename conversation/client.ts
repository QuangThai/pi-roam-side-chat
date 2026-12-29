import { uuidv7, withAbortSignal } from "@earendil-works/pi-roam/v1";
import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { useAction, useHost } from "@earendil-works/pi-roam/v1/web";
import { useCallback } from "react";
import { type Message, SideChat } from "../contract.ts";

const errors = {
	invalid: "This question is too long. Shorten the context or start a new side chat.",
	unavailable: "The conversation model is unavailable. Check the model selection and session permissions.",
	failed: "The model could not answer. Check the provider or try a shorter question.",
	timeout: "The model took too long to respond.",
	length: "The reply reached its length limit.",
	busy: "Too many side questions are running. Try again shortly.",
};

export function useAsk() {
	const host = useHost();
	const { overlap } = useAction();
	return useCallback(
		async function ask(
			where: MentionWhere,
			messages: Message[],
			signal: AbortSignal,
			onText: (full: string) => void,
		): Promise<void> {
			const { session, conversation } = where;
			if (!session || !conversation) throw new Error(errors.unavailable);
			signal.throwIfAborted();
			const result = await overlap(async (context) => {
				const ctx = withAbortSignal(signal, context);
				const ref = await host.get(SideChat, { session, conversation, request: uuidv7() }, ctx);
				try {
					if (!ref.ask || !ref.progress) return { status: "unavailable", text: "" } as const;
					const watch = await ref.progress.watch(ctx);
					try {
						watch.start(async (update) => {
							if (!signal.aborted && update.kind === "value" && update.value) onText(update.value);
						});
						return await ref.ask({ messages }, ctx);
					} finally {
						await watch.stop();
					}
				} finally {
					ref.release();
				}
			});
			signal.throwIfAborted();
			if (result.kind === "failed")
				throw new Error("Could not reach Side Chat. Check the connection and Send permission.");
			const { status, text } = result.value;
			if (text) onText(text);
			if (status !== "done") throw new Error(errors[status]);
		},
		[host, overlap],
	);
}
