import type { Float, Layout, Place, Tab, Turn } from "./types.ts";

export type Message = Pick<Turn, "role" | "content">;
export type Generate = (messages: Message[], signal: AbortSignal, onText: (full: string) => void) => Promise<void>;
type ReadContext = (signal: AbortSignal) => Promise<string>;
type State = {
	tabs: Tab[];
	active: string;
	layout: Layout;
	ratio: number;
	float: Float;
	shown: boolean;
	focusKey: number;
};
/** `own`: a question the person wrote, unlike the one Continue sends. */
type Run = { controller: AbortController; own: boolean };
type Anchor = { controller: AbortController; ready: Promise<string> };
const id = () => crypto.randomUUID();
const empty = (): State => ({
	tabs: [],
	active: "",
	layout: "split",
	ratio: 45,
	float: { right: 12, bottom: 12, width: 368, height: 512 },
	shown: false,
	focusKey: 0,
});

function asMessage(turn: Turn): Message {
	const quotes = turn.excerpts?.map((text) => `<excerpt>${JSON.stringify(text)}</excerpt>\n`).join("") ?? "";
	return { role: turn.role, content: quotes + turn.content };
}
class TooLong extends Error {}
// Trim complete pairs only. Don't split the current question or silently discard its excerpts.
export function requestMessages(anchor: string, turns: Turn[], question: Turn): Message[] {
	const prefix = `<main-context>${JSON.stringify(anchor.slice(-64000))}</main-context>\n`;
	const messages = [asMessage(question)];
	let room = 127000 - prefix.length - messages[0].content.length;
	if (room < 0) throw new TooLong("The question and excerpts are too long. Shorten them and try again.");
	for (let i = turns.length - 2; i >= 0 && messages.length < 63; i -= 2) {
		// A stopped reply stays on screen, so a follow-up may ask about it. Only one with no text has nothing to send.
		if (!turns[i + 1].content.trim()) continue;
		const pair = [asMessage(turns[i]), asMessage(turns[i + 1])];
		room -= pair[0].content.length + pair[1].content.length;
		if (room < 0) break;
		messages.unshift(...pair);
	}
	messages[0].content = prefix + messages[0].content;
	return messages;
}

function titleOf(text: string) {
	const line = text.trim().replace(/\s+/g, " ");
	return line.length > 60 ? `${line.slice(0, 59).trimEnd().toWellFormed()}…` : line;
}

/** A reply was cut off or stopped and nothing else is waiting to be sent, so asking for the rest is the next step. */
export function canContinue(t: Tab) {
	const last = t.turns.at(-1);
	return !t.busy && !!(last?.cut || last?.stopped) && !t.draft.trim() && !t.excerpts.length;
}

/** The tab once its run is stopped: text that arrived stays, and a question with no answer yet is a draft again. */
function halted(t: Tab, own = true): Tab {
	const [question, answer] = t.turns.slice(-2);
	if (answer.content.trim())
		return { ...t, busy: false, turns: [...t.turns.slice(0, -1), { ...answer, stopped: true }] };
	const before = { ...t, busy: false, turns: t.turns.slice(0, -2) };
	return own ? unsent(before, question.content, question.excerpts) : before;
}
/** Put a question back in front of anything written since. */
function unsent(t: Tab, draft: string, excerpts: string[] = []): Tab {
	return { ...t, draft: [draft, t.draft].filter(Boolean).join("\n"), excerpts: [...excerpts, ...t.excerpts] };
}

/** One store per mounted, authorized composer. No localStorage, no session-wide broadcast. */
export class SideStore {
	private state = empty();
	private listeners = new Set<() => void>();
	private anchors = new Map<string, Anchor>();
	private runs = new Map<string, Run>();
	private scroll = new Map<string, Place>();
	private readonly read: ReadContext;
	private readonly generate: Generate;
	constructor(read: ReadContext, generate: Generate) {
		this.read = read;
		this.generate = generate;
	}
	get = () => this.state;
	subscribe = (fn: () => void) => {
		this.listeners.add(fn);
		return () => {
			this.listeners.delete(fn);
		};
	};
	private update(patch: Partial<State>) {
		this.state = { ...this.state, ...patch };
		for (const fn of this.listeners) fn();
	}
	private find(key = this.state.active) {
		return this.state.tabs.find((t) => t.id === key);
	}
	private change(key: string, patch: Partial<Tab>) {
		this.update({ tabs: this.state.tabs.map((t) => (t.id === key ? { ...t, ...patch } : t)) });
	}
	private anchor(key: string) {
		const controller = new AbortController();
		const ready = this.read(controller.signal);
		// A newly opened tab can be empty indefinitely. Surface read failures on send.
		void ready.catch(() => {
			if (this.anchors.get(key)?.controller === controller) this.anchors.delete(key);
		});
		this.anchors.set(key, { controller, ready });
		return ready;
	}
	create = () => {
		const key = id();
		// Closed empty tabs are gone, so a count could repeat a name that is still open.
		const names = new Set(this.state.tabs.map((t) => t.title));
		let n = this.state.tabs.length + 1;
		while (names.has(`Side chat ${n}`)) n++;
		const tab: Tab = {
			id: key,
			title: n === 1 ? "Side chat" : `Side chat ${n}`,
			turns: [],
			excerpts: [],
			draft: "",
			busy: false,
			closed: false,
		};
		this.anchor(key);
		this.update({ tabs: [...this.state.tabs, tab], active: key, shown: true, focusKey: this.state.focusKey + 1 });
	};
	select = (key: string) => {
		if (!this.find(key)) return;
		this.update({
			active: key,
			shown: true,
			focusKey: this.state.focusKey + 1,
			tabs: this.state.tabs.map((t) => (t.id === key ? { ...t, closed: false, scroll: this.scroll.get(key) } : t)),
		});
	};
	open = (question = "") => {
		const t = this.find();
		if (!t || (question && (t.busy || t.draft || t.excerpts.length))) this.create();
		else this.select(t.id);
		if (question) {
			this.setDraft(question);
			void this.send();
		}
	};
	close = (key: string) => {
		// Keep what holds a conversation or a draft, to reopen from the menu. An unused tab just goes.
		const old = this.find(key);
		if (!old) return;
		const unused = !old.turns.length && !old.draft.trim() && !old.excerpts.length;
		if (unused) {
			this.anchors.get(key)?.controller.abort();
			this.anchors.delete(key);
			this.scroll.delete(key);
		}
		const tabs = this.state.tabs.flatMap((t) => (t.id !== key ? [t] : unused ? [] : [{ ...t, closed: true }]));
		const next = tabs.find((t) => t.id === this.state.active && !t.closed) ?? tabs.findLast((t) => !t.closed);
		if (next && key === this.state.active) tabs[tabs.indexOf(next)] = { ...next, scroll: this.scroll.get(next.id) };
		this.update({
			tabs,
			active: key === this.state.active ? (next?.id ?? key) : this.state.active,
			shown: !!next,
			focusKey: this.state.focusKey + 1,
		});
	};
	hide = () => this.update({ shown: false });
	setLayout = (layout: Layout) => this.update({ layout, focusKey: this.state.focusKey + 1 });
	resize = (n: number) => {
		if (Number.isFinite(n)) this.update({ ratio: Math.max(25, Math.min(75, n)) });
	};
	setFloat = (float: Float) => this.update({ float });
	/** No `place` means at the end, which moves as text arrives: reopen there. */
	saveScroll = (key: string, place?: Place) => {
		if (!place) this.scroll.delete(key);
		else this.scroll.set(key, place);
	};
	setDraft = (draft: string) => this.change(this.state.active, { draft, error: undefined });
	addExcerpt = (text: string) => {
		const t = this.find();
		if (t && text.trim()) this.change(t.id, { excerpts: [...t.excerpts, text], error: undefined });
	};
	removeExcerpt = (index: number) => {
		const t = this.find();
		if (t) this.change(t.id, { excerpts: t.excerpts.filter((_, i) => i !== index), error: undefined });
	};
	/** The draft and excerpts went to the main agent with the hand-off. Keep anything written since. */
	clearDraft = ({ id: key, draft, excerpts }: Tab) => {
		const t = this.find(key);
		if (t && t.draft === draft && t.excerpts === excerpts) this.change(key, { draft: "", excerpts: [] });
	};
	stop = () => {
		const t = this.find();
		if (!t?.busy) return;
		const run = this.runs.get(t.id);
		this.runs.delete(t.id);
		run?.controller.abort();
		this.change(t.id, halted(t, run?.own));
	};
	send = async (follow?: string) => {
		const t = this.find();
		if (!t || t.busy || (!follow && !t.draft.trim() && !t.excerpts.length)) return;
		// A follow-up of our own leaves what the person is writing alone.
		const draft = follow ? "" : t.draft;
		const excerpts = follow ? [] : t.excerpts;
		const controller = new AbortController();
		this.runs.set(t.id, { controller, own: !follow });
		const current = () => this.runs.get(t.id)?.controller === controller;
		const question: Turn = { id: id(), role: "user", content: follow ?? draft.trim(), excerpts };
		const answer: Turn = { id: id(), role: "assistant", content: "" };
		const turns = [...t.turns, question, answer];
		this.change(t.id, {
			title: t.turns.length ? t.title : titleOf(question.content || t.excerpts[0]),
			turns,
			busy: true,
			error: undefined,
			...(follow ? {} : { draft: "", excerpts: [] }),
		});
		let output = "";
		try {
			const anchor = await (this.anchors.get(t.id)?.ready ?? this.anchor(t.id));
			if (!current()) return;
			await this.generate(requestMessages(anchor, t.turns, question), controller.signal, (full) => {
				if (!current() || full === output) return;
				output = full;
				this.change(t.id, { turns: [...t.turns, question, { ...answer, content: full }] });
			});
			if (!current()) return;
			if (!output.trim()) throw new Error("No response received. Try again.");
			this.change(t.id, { busy: false });
		} catch (e) {
			if (!current()) return;
			const now = this.find(t.id)!;
			const error = e instanceof Error ? e.message : "Side chat failed.";
			// Text that arrived was paid for and may be enough. Keep it, and let the person ask for the rest.
			if (output.trim()) {
				this.change(t.id, {
					busy: false,
					error,
					turns: [...t.turns, question, { ...answer, content: output, cut: true }],
				});
				return;
			}
			this.change(t.id, {
				...unsent({ ...now, turns: t.turns }, draft, excerpts),
				busy: false,
				error,
				mustEdit: e instanceof TooLong,
			});
		} finally {
			if (current()) this.runs.delete(t.id);
		}
	};
	retry = () => {
		const t = this.find();
		void this.send(t && canContinue(t) ? "Continue from where you stopped." : undefined);
	};
	// Pi swaps the entire session tree when crossing the phone breakpoint.
	// Transfer only settled data and snapshots; never reuse a hook or request from the old tree.
	handOff() {
		const state = {
			...this.state,
			tabs: this.state.tabs.map((t) => ({
				...(t.busy ? halted(t, this.runs.get(t.id)?.own) : t),
				scroll: this.scroll.get(t.id),
			})),
		};
		const anchors = new Map(this.anchors);
		this.dispose();
		return (next: SideStore) => {
			for (const [key, anchor] of anchors) {
				next.anchors.set(key, anchor);
				void anchor.ready.catch(() => {
					if (next.anchors.get(key) === anchor) next.anchors.delete(key);
				});
			}
			for (const tab of state.tabs) if (tab.scroll !== undefined) next.scroll.set(tab.id, tab.scroll);
			next.update(state);
		};
	}
	dispose = () => {
		for (const { controller } of this.runs.values()) controller.abort();
		this.runs.clear();
		for (const { controller } of this.anchors.values()) controller.abort();
		this.anchors.clear();
		this.scroll.clear();
		this.state = empty();
	};
}
