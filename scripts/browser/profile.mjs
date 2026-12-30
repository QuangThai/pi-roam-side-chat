import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, release } from "node:os";

const baseline = new URL("../../docs/browser-benchmark.json", import.meta.url);
const warmup = 3;
const samples = 20;

async function exercise({ messages, warmup, samples, streams }) {
	const { fx } = window;
	const { store } = fx;
	const frame = () => new Promise(requestAnimationFrame);
	const column = document.querySelector("#column");
	const host = () => column.querySelector("[data-side-host]");
	const loaded = () => host().querySelectorAll("article").length === messages;
	const results = {};
	const tasks = [];
	const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
	observer.observe({ type: "longtask" });
	async function measure(name, prepare, run, check) {
		const layout = [];
		const nextFrame = [];
		const spans = [];
		for (let i = 0; i < warmup + samples; i++) {
			await prepare?.();
			await frame();
			const start = performance.now();
			run(i);
			// Let useSyncExternalStore flush, then require up-to-date geometry, not paint.
			await Promise.resolve();
			const width = host().offsetWidth;
			const elapsed = performance.now() - start;
			if (!width || !check(i, width)) throw new Error(`Unexpected UI: ${name} at sample ${i}`);
			await frame();
			const interval = performance.now() - start;
			if (i >= warmup) {
				spans.push([start, start + interval]);
				layout.push(elapsed);
				nextFrame.push(interval);
			}
		}
		await frame();
		tasks.push(...observer.takeRecords());
		const longTasks = tasks.filter((task) =>
			spans.some(([start, end]) => task.startTime < end && task.startTime + task.duration > start),
		).length;
		results[`${messages} messages: ${name}`] = { layout, nextFrame, longTasks };
	}
	await fx.seed(messages);
	await document.fonts.ready;
	await frame();
	const history = store.get().active;
	async function start() {
		store.setDraft("Question");
		void store.send();
		await frame();
		return fx.pending.shift();
	}
	if (streams) {
		for (let i = 1; i < 4; i++) store.create();
		const requests = [];
		for (const tab of store.get().tabs.slice(0, streams).reverse()) {
			store.select(tab.id);
			requests.push(await start());
		}
		let full = "";
		await measure(
			`stream batches of ${streams}`,
			null,
			(i) => {
				full += `Streaming **Markdown** and \`code\` step-${i}.\n\n`;
				for (const stream of requests) stream.emit(full);
			},
			(i) => host().querySelector("article:last-child").textContent.includes(`step-${i}.`),
		);
		if (streams === 1) {
			for (const size of [8192, 32768, 65536]) {
				const chunk = "Synthetic paragraph for reflow. ".repeat(size / 32);
				await measure(
					`stream ${size / 1024}K`,
					null,
					(i) => requests[0].emit(`${chunk}end-${i}.`),
					(i) => host().querySelector("article:last-child").textContent.includes(`end-${i}.`),
				);
			}
		}
		for (const stream of requests) stream.finish();
		return results;
	}
	await measure("reopen", store.hide, () => store.open(), loaded);
	await measure(
		"input",
		null,
		(i) => {
			const input = host().querySelector("textarea");
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(input, "x".repeat(i + 1));
			input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "x" }));
		},
		(i) => host().querySelector("textarea").value.length === i + 1 && store.get().tabs[0].draft.length === i + 1,
	);
	const ratio = (i) => (i % 2 ? 40 : 50);
	await measure(
		"resize",
		null,
		(i) => store.resize(ratio(i)),
		(i, width) => Math.abs(width - (column.clientWidth * ratio(i)) / 100) <= 1,
	);
	store.resize(45);
	await measure(
		"expand",
		() => store.setLayout("split"),
		() => store.setLayout("expanded"),
		(_, width) => width === column.clientWidth,
	);
	store.setLayout("split");
	let request;
	await measure(
		"stop before text",
		async () => {
			request = await start();
		},
		store.stop,
		() => request.signal.aborted && loaded() && host().querySelector("textarea").value === "Question",
	);
	if (messages === 100) {
		for (const count of [10, 30]) {
			while (store.get().tabs.length < count) store.create();
			const blank = store.get().active;
			await measure(
				`select of ${count}`,
				() => store.select(blank),
				() => store.select(history),
				loaded,
			);
		}
	}
	return results;
}

function stats(values) {
	values.sort((a, b) => a - b);
	return [0.5, 0.95].map((p) => Number(values[Math.ceil(values.length * p) - 1].toFixed(2)));
}

export async function profile(page) {
	const machine = {
		node: process.version,
		os: `${process.platform} ${release()} ${process.arch}`,
		cpu: cpus()[0].model,
		browser: page.context().browser().version(),
		viewport: page.viewportSize(),
	};
	const results = {};
	for (const [messages, streams] of [[20], [100], [300], [100, 1], [100, 4]]) {
		await page.reload();
		await page.waitForFunction(() => window.fx?.store);
		const rows = await page.evaluate(exercise, { messages, warmup, samples, streams });
		for (const [name, row] of Object.entries(rows)) {
			const [medianMs, p95Ms] = stats(row.layout);
			const [frameMedianMs, frameP95Ms] = stats(row.nextFrame);
			results[name] = { medianMs, p95Ms, frameMedianMs, frameP95Ms, longTasks: row.longTasks };
		}
	}
	console.log(machine);
	if (process.argv.includes("--save")) {
		const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
		const source = git("rev-parse", "HEAD");
		const dirty = !!git("status", "--porcelain");
		writeFileSync(baseline, `${JSON.stringify({ source, dirty, machine, warmup, samples, results }, null, "\t")}\n`);
	} else if (existsSync(baseline)) {
		const previous = JSON.parse(readFileSync(baseline, "utf8"));
		if (JSON.stringify(machine) !== JSON.stringify(previous.machine))
			console.warn("Different machine or runtime; deltas are informational only.");
		for (const [name, row] of Object.entries(results)) {
			const prior = previous.results[name]?.medianMs;
			if (prior) row.medianDelta = `${((row.medianMs / prior - 1) * 100).toFixed(1)}%`;
		}
	}
	console.table(results);
}
