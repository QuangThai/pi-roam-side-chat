import assert from "node:assert/strict";

// Use a fresh session per sample so inspection itself can't keep detached nodes alive.
async function sample(page, expectedTabs) {
	const tabs = await page.evaluate(() => {
		if (window.fx.store.get().shown || document.querySelector("[data-side-host]")) throw Error("Panel still mounted");
		return window.fx.store.get().tabs.length;
	});
	assert.equal(tabs, expectedTabs);
	const cdp = await page.context().newCDPSession(page);
	try {
		await cdp.send("HeapProfiler.collectGarbage");
		const { usedSize } = await cdp.send("Runtime.getHeapUsage");
		const counters = await cdp.send("Memory.getDOMCounters");
		const { detachedNodes } = await cdp.send("DOM.getDetachedDomNodes");
		return {
			tabs,
			heapBytes: usedSize,
			...counters,
			detachedTrees: detachedNodes.length,
			retainedNodes: detachedNodes.reduce((n, tree) => n + tree.retainedNodeIds.length, 0),
		};
	} finally {
		await cdp.detach();
	}
}

async function exercise({ phase, count }) {
	const { store, pending } = window.fx;
	const frame = () => new Promise(requestAnimationFrame);
	store.open();
	await frame();
	const original = store.get().active;
	for (let i = 0; i < count; i++) {
		if (phase === "hidden") {
			if (i) store.open();
			await frame();
			if (!document.querySelector("[data-side-host]")) throw Error("Panel never mounted");
			store.hide();
		} else if (phase === "emptyClosed") {
			store.create();
			await frame();
			store.close(store.get().active);
			if (store.get().active !== original) throw Error("Wrong tab after close");
		} else if (phase === "stopped") {
			store.setDraft(`Request ${i}`);
			const done = store.send();
			await frame();
			const [request] = pending.splice(0);
			if (!request || request.signal.aborted) throw Error("Request did not start");
			store.stop();
			if (!request.signal.aborted) throw Error("Request did not abort");
			request.finish();
			await done;
			store.setDraft("");
		} else if (phase === "layouts") {
			for (const layout of ["mini", "expanded", "split"]) {
				store.setLayout(layout);
				await frame();
				if (!document.querySelector(`[data-side-host] [data-layout="${layout}"]`)) throw Error(`Missing ${layout}`);
			}
		}
		await frame();
	}
	store.hide();
	await frame();
}

export async function memory(page) {
	const workload = { hidden: 100, emptyClosed: 100, stopped: 50, layouts: 20 };
	async function mount(session) {
		await page.evaluate((s) => window.fx.mount(s), session);
		await page.waitForFunction((s) => document.querySelector("[data-transcript]")?.dataset.transcript === s, session);
	}
	const historyMessages = 500;
	const graceMs = 1700;
	async function round(id) {
		const samples = {};
		for (const [phase, count] of Object.entries(workload)) {
			await page.evaluate(exercise, { phase, count: id ? count : 3 });
			samples[phase] = await sample(page, 1);
		}
		await page.evaluate(async (n) => {
			const { store } = window.fx;
			await window.fx.seed(n);
			await new Promise(requestAnimationFrame);
			if (document.querySelectorAll("[data-side-host] article").length !== n) throw Error("Incomplete history");
			store.close(store.get().active);
			await new Promise(requestAnimationFrame);
		}, historyMessages);
		await page.waitForTimeout(graceMs);
		samples.historyClosed = await sample(page, 1);
		// Store-only close bypasses Bridge's focus return. Compare with keyboard dismissal.
		await page.evaluate(() => window.fx.store.open());
		await page.locator("[data-side-host] textarea:focus").waitFor();
		await page.keyboard.press("Escape");
		await page.locator("#main:focus").waitFor();
		await page.waitForTimeout(graceMs);
		samples.afterEscape = await sample(page, 1);
		await page.evaluate(() => window.fx.store.close(window.fx.store.get().active));
		const key = await page.evaluate(() => window.fx.store.get().tabs[0].id);
		await mount(`away-${id}`);
		await mount(`memory-${id}`);
		assert.deepEqual(
			await page.evaluate(() => {
				const tab = window.fx.store.get().tabs[0];
				return [tab?.id, tab?.closed, tab?.turns.length];
			}),
			[key, true, historyMessages],
		);
		for (let i = 0; i < 10; i++) {
			await mount(`churn-${id}-${i}`);
			await page.evaluate(() => window.fx.store.open());
		}
		await mount(`memory-${id + 1}`);
		// Let useSideStore expire the old session's hand-off before comparing with baseline.
		await page.waitForTimeout(graceMs);
		samples.afterGrace = await sample(page, 0);
		return samples;
	}
	await mount("memory-0");
	const baseline = (await round(0)).afterGrace;
	const result = { workload, historyMessages, graceMs, baseline, rounds: [await round(1), await round(2)] };
	console.log(JSON.stringify(result, null, 2));
	return result;
}
