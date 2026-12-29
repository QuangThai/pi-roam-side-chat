import type { ComposerHandle } from "@earendil-works/pi-roam/v1/web/transcript";

// The optional host patch owns one channel per editor, not per session (two panes can
// show the same conversation). Only discovery uses window. No draft text travels on it.
export type SlashBridge = Pick<ComposerHandle, "quote"> & { events: EventTarget };

export function lookup(actions: object, target: EventTarget = window): SlashBridge | undefined {
	const detail: { actions: object; bridge?: SlashBridge } = { actions };
	target.dispatchEvent(new CustomEvent("quangthai:side-chat:lookup:v1", { detail }));
	return detail.bridge;
}

// A completion alone would be dangerous: on a stock host, picking it and sending
// would put the question straight into the main transcript.
const connected = new WeakSet<EventTarget>();
export function available(bridge?: SlashBridge): boolean {
	return !!bridge && connected.has(bridge.events);
}

export function listen({ events }: SlashBridge, accept: (question: string) => boolean): () => void {
	const receive = (event: Event) => {
		event.stopImmediatePropagation();
		const { question } = (event as CustomEvent<{ question: string }>).detail;
		// Strict, synchronous acknowledgment. A throw, Promise or refusal keeps the draft.
		if (accept(question) === true) event.preventDefault();
	};
	events.addEventListener("submit", receive);
	connected.add(events);
	return () => {
		events.removeEventListener("submit", receive);
		connected.delete(events);
	};
}
