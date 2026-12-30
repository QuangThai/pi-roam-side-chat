import assert from "node:assert/strict";
import { test } from "node:test";
import { requestMessages, SideStore } from "../conversation/store.ts";

const tick = () => new Promise((r) => setImmediate(r));
function setup() {
	let n = 0;
	const calls = [];
	const store = new SideStore(
		async () => `anchor${++n}`,
		(messages, signal, text) =>
			new Promise((resolve, reject) => calls.push({ messages, signal, text, resolve, reject })),
	);
	const tab = () => store.get().tabs.find((t) => t.id === store.get().active);
	return { store, calls, tab };
}
test("snapshots on open, reuses context across follow-ups, restores draft without new generation", async () => {
	const { store, calls, tab } = setup();
	store.open();
	store.setDraft("question");
	store.addExcerpt("reference");
	const done = store.send();
	await tick();
	assert.match(calls[0].messages[0].content, /anchor1.*\n.*reference/);
	calls[0].text("answer");
	calls[0].resolve();
	await done;
	store.open("follow-up");
	await tick();
	assert.equal(calls[1].messages.length, 3);
	assert.equal(calls[1].messages[1].content, "answer");
	assert.match(calls[1].messages[0].content, /anchor1/);
	store.setDraft("next");
	store.close(tab().id);
	assert.equal(store.get().shown, false);
	store.open();
	assert.equal(tab().draft, "next");
	assert.equal(calls.length, 2);
	store.dispose();
	assert.ok(calls[1].signal.aborted);
});
test("stop during a stream ignores late output; other tabs continue independently", async () => {
	const { store, calls, tab } = setup();
	store.open("a");
	const first = tab().id;
	store.create();
	store.open("b");
	const second = tab().id;
	await tick();
	calls[0].text("partial");
	store.select(first);
	store.stop();
	calls[0].text("late");
	calls[1].text("other");
	for (const c of calls) c.resolve();
	await tick();
	assert.ok(calls[0].signal.aborted);
	assert.ok(!calls[1].signal.aborted);
	assert.equal(tab().turns.at(-1).content, "partial");
	assert.equal(tab().turns.at(-1).stopped, true);
	store.select(second);
	assert.equal(tab().turns.at(-1).content, "other");
	assert.match(calls[1].messages[0].content, /anchor2/);
});
test("retry restores unsent text and excerpts without overwriting edits", async () => {
	const { store, calls, tab } = setup();
	store.open();
	store.addExcerpt("excerpt");
	store.open("separate");
	await tick();
	assert.equal(store.get().tabs.length, 2);
	store.setDraft("draft");
	calls[0].reject(new Error("offline"));
	await tick();
	assert.equal(tab().draft, "separate\ndraft");
	assert.equal(tab().error, "offline");
	void store.send();
	await tick();
	assert.equal(calls.length, 2);
	store.dispose();
});
test("a reply cut off midway is kept, and the draft is left alone", async () => {
	const { store, calls, tab } = setup();
	store.open("question");
	await tick();
	calls[0].text("first half");
	store.setDraft("writing");
	calls[0].reject(new Error("The reply reached its length limit."));
	await tick();
	assert.equal(tab().turns.at(-1).content, "first half");
	assert.ok(tab().turns.at(-1).cut);
	assert.equal(tab().draft, "writing");
	assert.match(tab().error, /length limit/);
	void store.send();
	await tick();
	assert.equal(calls[1].messages.at(-2).content, "first half");
	assert.equal(calls[1].messages.at(-1).content, "writing");
	store.dispose();
});
test("closing forgets an unused tab and keeps a used one to reopen", async () => {
	const { store, tab } = setup();
	store.open();
	store.setDraft("keep me");
	const used = tab().id;
	store.create();
	const unused = tab().id;
	store.create();
	assert.equal(tab().title, "Side chat 3");
	store.close(unused);
	store.create();
	assert.equal(new Set(store.get().tabs.map((t) => t.title)).size, 3);
	store.close(used);
	assert.ok(store.get().tabs.find((t) => t.id === used).closed);
	assert.ok(!store.get().tabs.some((t) => t.id === unused));
	for (const { id } of store.get().tabs.filter((t) => !t.closed)) store.close(id);
	assert.equal(store.get().shown, false);
	store.open();
	assert.equal(tab().draft, "");
	store.select(used);
	assert.equal(tab().draft, "keep me");
	store.dispose();
});
test("cancel while snapshot pending never starts a request", async () => {
	const { store, calls } = setup();
	store.open("a");
	store.stop();
	await tick();
	assert.equal(calls.length, 0);
});
test("limits messages in pairs and refuses oversized drafts", () => {
	const text = { role: "user", content: "q" };
	const turns = Array.from({ length: 80 }, (_, i) => (i % 2 ? { role: "assistant", content: "a" } : text));
	const messages = requestMessages("context", turns, text);
	assert.equal(messages.length, 63);
	assert.equal(text.content, "q");
	assert.throws(() => requestMessages("", [], { ...text, content: "x".repeat(130000) }));
});
test("responsive remount transfers drafts, committed context and history without sharing requests", async () => {
	const a = setup();
	a.store.open("A");
	await tick();
	a.store.setDraft("draft");
	const b = setup();
	a.store.handOff()(b.store);
	assert.ok(a.calls[0].signal.aborted);
	assert.equal(b.tab().draft, "A\ndraft");
	assert.equal(b.tab().turns.length, 0);
	assert.equal(b.calls.length, 0);
	b.store.dispose();
});
test("a hand-off clears the draft it sent, not one edited since", async () => {
	const { store, tab } = setup();
	store.open();
	store.setDraft("do it");
	const sent = tab();
	store.setDraft("something else");
	store.clearDraft(sent);
	assert.equal(tab().draft, "something else");
	store.clearDraft(tab());
	assert.equal(tab().draft, "");
	store.dispose();
});
test("a follow-up after Stop still knows the part that arrived", async () => {
	const { store, calls } = setup();
	store.open("list trees");
	await tick();
	calls[0].text("1. Oak");
	store.stop();
	store.open("what was the first?");
	await tick();
	assert.deepEqual(
		calls[1].messages.map((m) => m.content.replace(/^<main-context>.*\n/, "")),
		["list trees", "1. Oak", "what was the first?"],
	);
	store.dispose();
});
test("Stop before any text returns the question to the draft", async () => {
	const { store, calls, tab } = setup();
	store.open();
	store.addExcerpt("excerpt");
	store.setDraft("question");
	void store.send();
	await tick();
	store.setDraft("more");
	store.stop();
	assert.deepEqual([tab().turns, tab().draft, tab().excerpts], [[], "question\nmore", ["excerpt"]]);
	assert.ok(!tab().busy && !tab().error);
	calls[0].text("late");
	assert.deepEqual(tab().turns, []);
	store.dispose();
});
test("reopens at the end after reading to the end, and in place otherwise", () => {
	const { store, tab } = setup();
	store.open();
	store.setDraft("keep");
	const { id } = tab();
	const place = { index: 3, top: -8 };
	store.saveScroll(id, place);
	store.hide();
	store.open();
	assert.equal(tab().scroll, place);
	store.saveScroll(id);
	store.hide();
	store.open();
	assert.equal(tab().scroll, undefined);
	store.dispose();
});
test("opening keeps the floating layout", () => {
	const { store } = setup();
	store.open();
	store.setLayout("mini");
	store.hide();
	store.open();
	assert.equal(store.get().layout, "mini");
	store.dispose();
});
test("a long question gives a title that shows it was cut", async () => {
	const { store, tab } = setup();
	store.open(`  why ${"very ".repeat(30)}long`);
	assert.ok(tab().title.length <= 60);
	assert.match(tab().title, /^why very .*…$/);
	store.dispose();
});
test("the floating window keeps its place and size while hidden", () => {
	const { store } = setup();
	store.open();
	store.setLayout("mini");
	const float = { right: 200, bottom: 90, width: 460, height: 400 };
	store.setFloat(float);
	store.hide();
	store.open();
	assert.equal(store.get().layout, "mini");
	assert.deepEqual(store.get().float, float);
	store.dispose();
});
test("a question that is too long asks for an edit, which clears the error", async () => {
	const { store, calls, tab } = setup();
	store.open();
	store.addExcerpt("y".repeat(127_500));
	store.setDraft("Why?");
	await store.send();
	assert.match(tab().error, /too long/);
	assert.equal(tab().mustEdit, true);
	store.removeExcerpt(0);
	assert.equal(tab().error, undefined);
	const done = store.send();
	await tick();
	calls[0].reject(new Error("offline"));
	await done;
	assert.equal(tab().error, "offline");
	assert.equal(tab().mustEdit, false);
	store.dispose();
});

test("closing 100 unused tabs cancels their reads without disturbing the original draft", () => {
	const reads = [];
	const store = new SideStore(async (signal) => {
		reads.push(signal);
		return "";
	}, assert.fail);
	store.open();
	store.setDraft("keep");
	const original = store.get().active;
	for (let i = 0; i < 100; i++) {
		store.create();
		store.close(store.get().active);
	}
	assert.equal(store.get().active, original);
	assert.deepEqual(
		store.get().tabs.map((t) => t.draft),
		["keep"],
	);
	assert.equal(reads.length, 101);
	assert.ok(reads.slice(1).every((s) => s.aborted));
	assert.ok(!reads[0].aborted);
	store.dispose();
	assert.ok(reads[0].aborted);
});

test("disposing four streams ignores late updates, failures and completion", async () => {
	const { store, calls } = setup();
	const pending = [];
	for (let i = 0; i < 4; i++) {
		store.create();
		store.setDraft(`request ${i}`);
		pending.push(store.send());
	}
	await tick();
	assert.equal(calls.length, 4);
	for (const call of calls) call.text("partial");
	store.dispose();
	const reset = store.get();
	for (const [i, call] of calls.entries()) {
		assert.ok(call.signal.aborted);
		call.text("late");
		if (i % 2) call.reject(new Error("late failure"));
		else call.resolve();
	}
	await Promise.all(pending);
	assert.equal(store.get(), reset);
	assert.equal(reset.tabs.length, 0);
});

test("a failed snapshot is retried before sending, never replaced by empty context", async () => {
	let reads = 0;
	const sent = [];
	const store = new SideStore(
		async () => {
			if (!reads++) throw new Error("offline");
			return "fresh";
		},
		async (messages, _, text) => {
			sent.push(messages);
			text("ok");
		},
	);
	store.open();
	store.setDraft("retry me");
	await store.send();
	assert.equal(sent.length, 0);
	assert.equal(store.get().tabs[0].draft, "retry me");
	await store.send();
	assert.equal(reads, 2);
	assert.match(sent[0][0].content, /fresh.*\nretry me/);
	store.dispose();
});

test("resize clamps to panel limits, ignores invalid input and respects unsubscribe", () => {
	const { store } = setup();
	const seen = [];
	const unsubscribe = store.subscribe(() => seen.push(store.get().ratio));
	for (const n of [0, NaN, 45, Infinity, 100]) store.resize(n);
	unsubscribe();
	store.resize(50);
	assert.deepEqual(seen, [25, 45, 75]);
	store.dispose();
});
