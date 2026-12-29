import { arr, method, obj, oneOf, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { self } from "./plugin.ts";

export const inputLimit = 128_000;
const message = obj({ role: oneOf("user", "assistant"), content: str({ min: 1, max: inputLimit }) });
export type Message = Static<typeof message>;
const text = str({ max: 128_000 });
const result = obj({ status: oneOf("done", "unavailable", "invalid", "timeout", "length", "busy", "failed"), text });
export type Answer = Static<typeof result>;

// Each call holds its own progress stream; no shared transcript or replay endpoint.
export const SideChat = self.remote("ask", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey, request: str({ min: 36, max: 36 }) },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { progress: text },
	methods: { ask: method(obj({ messages: arr(message, { min: 1, max: 64 }) }), result) },
	ticks: { send: { gives: ["progress", "ask"] } },
});
