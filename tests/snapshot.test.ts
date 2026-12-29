import assert from "node:assert/strict";
import test from "node:test";
import { AssistantEntry } from "@earendil-works/pi-roam/v1";
import { inputDraft } from "@earendil-works/pi-roam/v1/harness";
import { redact } from "../conversation/redact.ts";
import { gather, transcript } from "../conversation/snapshot.ts";

const me = { kind: "person", person: "me", name: "Sender Name" };
const text = (text) => ({ type: "text", text });
function input(words, author = me, mentions = [], digest = undefined) {
	const draft = inputDraft(author, words, mentions, undefined, digest);
	return { ...draft.entry, model: [{ role: "user", content: draft.content }] };
}
function answer(words, stopReason = "stop", parts = []) {
	return { kind: AssistantEntry.kind, model: [{ role: "assistant", stopReason, content: [...parts, text(words)] }] };
}

test("keeps conversation order, typed paths and final text without metadata or expanded files", () => {
	const entry = input(
		"Look at @src/view.ts",
		me,
		[
			{
				mention: { type: "path", label: "src/view.ts", subject: { private: "hidden" } },
				content: [text("expanded file"), { type: "image", data: "image bytes" }],
			},
		],
		{ messages: 1, text: "private chat digest" },
	);
	const reply = answer("Use `src/view.ts:4`.", "stop", [{ type: "thinking", thinking: "hidden" }]);
	assert.equal(transcript([entry, reply], me.person), "User: Look at @src/view.ts\n\nAssistant: Use `src/view.ts:4`.");
});

test("ignores other senders, custom entries, tool exchanges, partial answers and failed runs", () => {
	assert.equal(
		transcript(
			[
				input("other", { ...me, person: "someone else" }),
				{ ...input("plugin"), kind: "other.plugin" },
				{ ...input("agent"), data: { author: { kind: "agent" } } },
				{ kind: "pi.toolResult", model: [{ role: "toolResult", content: [text("data")] }] },
				answer("partial", "aborted"),
				answer("partial", "length"),
				answer("partial", "error"),
				answer("tool", "stop", [{ type: "toolCall", arguments: { key: "value" } }]),
				answer("<think>private</think>"),
			],
			me.person,
		),
		"",
	);
});

test("hides credential values, before the text budget cuts them", () => {
	for (const [before, after] of [
		["password: hunter22", "password: [redacted]"],
		["password: hun,ter;2&2 ok", "password: [redacted] ok"],
		['password: "a\\"b c" ok', "password: [redacted] ok"],
		["https://h/x?X-Amz-Signature=ab,c&y=1", "https://h/x?X-Amz-Signature=[redacted]&y=1"],
		["the password is hunter22 ok", "the password is [redacted] ok"],
		["mật khẩu là hunter22", "mật khẩu là [redacted]"],
		["Authorization: Bearer hidden", "Authorization: [redacted]"],
		["use ghp_123456789abcdefgh", "use [redacted]"],
		["OPENAI_API_KEY=hidden", "OPENAI_API_KEY=[redacted]"],
		['{"client_secret": "a b"}', '{"client_secret": [redacted]}'],
		["see https://host/path?token=abc&page=2", "see https://host/path?token=[redacted]&page=2"],
		["postgres://me:pw@host/db", "postgres://[redacted]@host/db"],
		["-----BEGIN PRIVATE KEY-----\nabc", "[redacted]"],
		["x9".repeat(20), "[redacted]"],
		["<think>private</think>final", "final"],
		["<thinking>never closed", ""],
	])
		assert.equal(redact(before), after);
	const long = transcript([answer(`${"word ".repeat(12_700)}password: hunter22 ${"word ".repeat(200)}`)], me.person);
	assert.ok(!long.includes("hunter"));
});

test("keeps ordinary coding talk that only resembles a credential", () => {
	for (const text of [
		"Fix the password reset form",
		"Commit 50c1c5dc536493826fc66e220598f38b831d5bde fixes it",
		"The cookie banner overlaps the footer",
		"See https://example.com/docs?page=2",
		"Use validateIncomingRequestAuthorizationHeader()",
		"The API key is read in config.ts",
		"id 123e4567-e89b-12d3-a456-426614174000",
	])
		assert.equal(redact(text), text);
});

test("reads past a long tool run to the request it answers", async () => {
	const tool = { kind: "pi.toolResult", model: [{ role: "toolResult", content: [text("data")] }] };
	const all = [input("old"), answer("done"), input("run the audit"), ...Array(450).fill(tool)].map((entry, i) => ({
		...entry,
		id: i + 1,
	}));
	let reads = 0;
	const read = async (max) => {
		reads++;
		const upTo = all.filter((entry) => entry.id <= max);
		return { items: upTo.slice(-100), more: upTo.length > 100 };
	};
	assert.equal(await gather(read, all.length, me.person), "User: old\n\nAssistant: done\n\nUser: run the audit");
	assert.equal(reads, 5);
});

test("bounds entry count and UTF-16 length while keeping the newest message intact", () => {
	const many = Array.from({ length: 101 }, (_, index) => input(`message ${index}`));
	assert.ok(transcript(many, me.person).startsWith("User: message 1\n"));
	const context = transcript([input("old"), answer("😀".repeat(40_000)), input("new")], me.person);
	assert.equal(context.length, 64_000);
	assert.ok(context.isWellFormed());
	assert.ok(context.startsWith("Assistant: "));
	assert.ok(context.endsWith("…\n\nUser: new"));
});
