import assert from "node:assert/strict";
import { test } from "node:test";
import { handoffContext, handoffText } from "../conversation/handoff.ts";
import type { Turn } from "../conversation/types.ts";

let n = 0;
const pair = (question: string, answer: string, more: Partial<Turn> = {}): Turn[] => [
	{ id: `${++n}`, role: "user", content: question },
	{ id: `${++n}`, role: "assistant", content: answer, ...more },
];

test("a hand-off puts the request first, then the discussion in order", () => {
	const text = handoffText("  Do B. ", handoffContext([...pair("A or B?", "B."), ...pair("Why?", "Faster.")]));
	assert.match(text, /^Do B\.\n\nContext from a side chat:/);
	assert.ok(text.indexOf("A or B?") < text.indexOf("Why?"));
	assert.ok(text.indexOf("Why?") < text.indexOf("Faster."));
});
test("a hand-off keeps excerpts, marks unfinished answers and skips empty ones", () => {
	const turns = [...pair("one", "part", { stopped: true }), ...pair("two", "", { stopped: true })];
	turns[0].excerpts = ["quoted"];
	const context = handoffContext(turns, ["pending"]);
	assert.match(context, /quoted[\s\S]*one[\s\S]*\(incomplete\):\npart[\s\S]*pending/);
	assert.doesNotMatch(context, /two/);
});
test("a long side chat keeps its latest turns and says that some are missing", () => {
	const context = handoffContext([...pair("old", "x".repeat(40_000)), ...pair("new", "y".repeat(40_000))]);
	assert.match(context, /^\(Part of the discussion/);
	assert.doesNotMatch(context, /old/);
	assert.match(context, /new/);
	const one = handoffContext(pair("only", "z".repeat(90_000)));
	assert.match(one, /only/);
	assert.ok(one.length < 61_000);
});
