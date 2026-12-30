import "./runtime.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus, release } from "node:os";
import { AssistantEntry } from "@earendil-works/pi-roam/v1";
import { handoffContext } from "../conversation/handoff.ts";
import { redact } from "../conversation/redact.ts";
import { transcript } from "../conversation/snapshot.ts";
import { requestMessages, SideStore } from "../conversation/store.ts";

const baseline = new URL("../docs/benchmark.json", import.meta.url);
const save = process.argv.includes("--save");
const previous = save ? null : JSON.parse(readFileSync(baseline, "utf8"));
const machine = { node: process.version, os: `${process.platform} ${release()} ${process.arch}`, cpu: cpus()[0].model };
const samples = 50;
const warmup = 10;
const results = {};
// Each sample times a batch. Keep checks outside the timed region.
async function measure(name, batch, run, check) {
	const times = [];
	for (let i = -warmup; i < samples; i++) {
		let value;
		const start = performance.now();
		for (let j = 0; j < batch; j++) value = await run();
		const elapsed = (performance.now() - start) / batch;
		check(value);
		if (i >= 0) times.push(elapsed);
	}
	times.sort((a, b) => a - b);
	const percentile = (p) => Number(times[Math.ceil(samples * p) - 1].toFixed(5));
	results[name] = { batch, medianMs: percentile(0.5), p95Ms: percentile(0.95) };
}
const prose = "Discuss the implementation and describe any trade-offs. ".repeat(1200).slice(0, 64000);
const reply = {
	kind: AssistantEntry.kind,
	model: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: prose.slice(0, 640) }] }],
};
for (const size of [100, 500, 1000]) {
	const entries = Array.from({ length: size }, (_, i) => (i % (size / 100) === 0 ? reply : { kind: "tool" }));
	await measure(
		`snapshot-${size}`,
		1,
		() => transcript(entries, "me"),
		(text) => assert.ok(text.length > 63000 && text.length <= 64000),
	);
}
const credentials = "password=fake123\nKeep this text.\n".repeat(1900);
await measure(
	"redact-1900",
	1,
	() => redact(credentials),
	(text) => {
		assert.ok(text.includes("[redacted]"));
		assert.ok(!text.includes("fake123"));
	},
);
const turns = Array.from({ length: 500 }, (_, i) => ({
	id: String(i),
	role: i % 2 ? "assistant" : "user",
	content: prose.slice(0, 1000),
}));
await measure(
	"request-500",
	50,
	() => requestMessages(prose, turns, turns[0]),
	(messages) => assert.equal(messages.length, 61),
);
await measure(
	"handoff-500",
	150,
	() => handoffContext(turns),
	(text) => assert.ok(text.length > 58000 && text.length < 61000),
);
const tabs = new SideStore(async () => "", assert.fail);
for (let i = 0; i < 100; i++) tabs.create();
const ids = tabs.get().tabs.map((t) => t.id);
await measure(
	"select-100-tabs",
	10,
	() => {
		for (const id of ids) tabs.select(id);
		return tabs.get().active;
	},
	(id) => assert.equal(id, ids.at(-1)),
);
tabs.dispose();
for (const chunks of [100, 1000, 10000]) {
	const updates = Array.from({ length: chunks }, (_, i) => prose.slice(0, i + 1));
	await measure(
		`stream-${chunks}`,
		10000 / chunks,
		async () => {
			const store = new SideStore(
				async () => "",
				async (_, __, text) => {
					for (const update of updates) text(update);
				},
			);
			store.open();
			store.setDraft("sample");
			await store.send();
			const answer = store.get().tabs[0].turns.at(-1).content;
			store.dispose();
			return answer.length;
		},
		(length) => assert.equal(length, chunks),
	);
}
console.log(machine);
if (save) {
	const dirty = execFileSync("git", ["status", "--porcelain", "--", "conversation"], { encoding: "utf8" });
	if (dirty) throw new Error("Commit conversation sources before recording their revision.");
	const source = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
	writeFileSync(baseline, `${JSON.stringify({ source, machine, warmup, samples, results }, null, "\t")}\n`);
} else {
	if (JSON.stringify(previous.machine) !== JSON.stringify(machine))
		console.warn("Different machine or runtime; deltas are informational only.");
	for (const [name, row] of Object.entries(results)) {
		const prior = previous.results[name];
		if (prior?.medianMs && prior.batch === row.batch)
			row.medianDelta = `${((row.medianMs / prior.medianMs - 1) * 100).toFixed(1)}%`;
	}
}
console.table(results);
