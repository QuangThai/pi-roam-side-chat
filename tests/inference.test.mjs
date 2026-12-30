import assert from "node:assert/strict";
import test from "node:test";
import { infer } from "../backend/inference.ts";

const choice = { provider: "fake", model: "sample" };
const history = [
	{ role: "user", content: "ask" },
	{ role: "assistant", content: "reply" },
	{ role: "user", content: "continue" },
];
async function run(stopReason, output, cancel = false) {
	const controller = new AbortController();
	const updates = [];
	const accounted = [];
	const response = {
		stopReason,
		content: [
			{ type: "thinking", thinking: "hidden" },
			{ type: "text", text: output },
		],
	};
	const models = {
		getModel: () => ({ provider: choice.provider, id: choice.model, input: ["text"], maxTokens: 4096 }),
		streamSimple(_, context, options) {
			assert.equal(options.maxTokens, 4096);
			assert.equal(options.maxRetries, 0);
			assert.equal(context.tools, undefined);
			assert.deepEqual(context.messages[1].content, [{ type: "text", text: "reply" }]);
			return {
				async *[Symbol.asyncIterator]() {
					yield { type: "thinking_delta", delta: "hidden" };
					if (cancel) controller.abort();
					yield { type: "text_delta", delta: output };
				},
				result: async () => response,
			};
		},
	};
	const answer = await infer(
		models,
		choice,
		history,
		controller.signal,
		(text) => updates.push(text),
		(value) => accounted.push(value),
	);
	assert.deepEqual(accounted, [response]);
	const prefix = output.slice(0, 128000);
	assert.deepEqual(updates, cancel ? [] : [prefix.isWellFormed() ? prefix : prefix.slice(0, -1)]);
	return answer;
}
test("inference bounds progress and final text and marks token or character limits", async () => {
	assert.deepEqual(await run("length", "short"), { status: "length", text: "short" });
	assert.deepEqual(await run("stop", "x".repeat(128001)), { status: "length", text: "x".repeat(128000) });
});
test("aborted or failed inference accounts usage without returning a final answer", async () => {
	assert.deepEqual(await run("stop", "late", true), { status: "failed", text: "" });
	assert.deepEqual(await run("error", "partial"), { status: "failed", text: "" });
});
test("truncation never leaves half an emoji in progress or final output", async () => {
	const result = await run("stop", `${"x".repeat(127999)}🧪`);
	assert.equal(result.status, "length");
	assert.equal(result.text.length, 127999);
	assert(result.text.isWellFormed());
});
