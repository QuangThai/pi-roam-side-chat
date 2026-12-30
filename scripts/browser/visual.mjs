import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const cases = [
	["empty", 1366, 768],
	["dark", 1366, 768],
	["draft", 360, 800],
	["excerpt", 390, 844],
	["history", 768, 1024],
	["expanded", 1920, 1080],
	["floating", 1366, 768],
	["overflow", 390, 844],
	["menu", 1366, 768],
	["markdown", 360, 800],
	["handoff", 390, 844],
	["error", 360, 800],
	["offline", 1366, 768],
	["narrow", 1366, 768, 739],
	["boundary", 1366, 768, 740],
	["wide", 1366, 768, 741],
];
async function scene(page, [name, width, height, column = width], index) {
	await page.setViewportSize({ width, height });
	await page.emulateMedia({ colorScheme: index % 2 ? "dark" : "light" });
	await page.reload();
	await page.waitForFunction(() => window.fx?.store);
	await page.addStyleTag({
		content:
			"*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
	});
	await page.mouse.move(0, 0);
	await page.evaluate(
		async ({ name, column }) => {
			document.querySelector("#column").style.width = `${column}px`;
			const { fx } = window;
			const s = fx.store;
			s.open();
			if (["history", "expanded", "floating", "handoff"].includes(name)) await fx.seed(name === "history" ? 100 : 6);
			if (name === "expanded") s.setLayout("expanded");
			if (name === "floating") s.setLayout("mini");
			if (name === "draft") s.setDraft("Tiếng Việt 🙂\n".repeat(50));
			if (name === "excerpt") s.addExcerpt("Selected context ".repeat(40));
			if (["overflow", "menu"].includes(name)) for (let i = 0; i < 12; i++) s.create();
			if (["error", "offline", "markdown"].includes(name)) {
				s.setDraft("A synthetic question");
				if (name === "offline") fx.connection = "offline";
				if (name === "markdown")
					fx.answer =
						"**Notes**\n\n- one\n- two\n\n|a|b|\n|---|---|\n|1|2|\n\n```js\nconst x = 3;\n```\n\n" +
						"x".repeat(128);
				const request = s.send();
				await Promise.resolve();
				if (name === "error") fx.pending[0].fail("Model unavailable");
				if (name !== "offline") await request;
			}
			await document.fonts.ready;
		},
		{ name, column },
	);
	const panel = page.locator("[data-layout]");
	const layout = name === "floating" ? "mini" : column < 740 || name === "expanded" ? "expanded" : "split";
	await page.locator(`[data-side-host] [data-layout=${layout}]`).waitFor();
	if (name === "menu") await page.getByLabel("Other side chats").click();
	if (name === "handoff") await page.getByRole("button", { name: "Hand off" }).click();
	if (name === "excerpt") await page.getByTitle("Preview excerpt").click();
	if (["handoff", "excerpt", "menu"].includes(name)) await page.locator("[role=dialog],[role=menu]").waitFor();
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
	assert.deepEqual(
		await panel.evaluate((el) => {
			const b = el.getBoundingClientRect();
			const column = document.querySelector("#column");
			const failures = [];
			if (b.x < -1 || b.y < -1 || b.right > column.clientWidth + 1 || b.bottom > innerHeight + 1)
				failures.push("panel");
			for (const node of el.querySelectorAll('textarea,header > button:not([tabindex="-1"])')) {
				const box = node.getBoundingClientRect();
				if (!box.width || box.left < b.left - 1 || box.right > b.right + 1 || box.bottom > b.bottom + 1)
					failures.push(node.outerHTML.slice(0, 80));
			}
			for (const node of [document.documentElement, el, el.querySelector("[role=region]")])
				if (node.scrollWidth > node.clientWidth + 1)
					failures.push(`overflow ${node.tagName} ${node.scrollWidth}/${node.clientWidth}`);
			return failures;
		}),
		[],
		name,
	);
}
export async function visual(page) {
	const baseline = "scripts/browser/visual.json";
	const save = process.argv.includes("--save");
	const expected = save ? {} : JSON.parse(await readFile(baseline, "utf8"));
	const results = {};
	const changed = [];
	for (const [i, c] of cases.entries()) {
		await scene(page, c, i);
		const name = c[0];
		const png = await page.screenshot({
			path: `docs/verification/${name}.png`,
			animations: "disabled",
			caret: "hide",
		});
		results[name] = createHash("sha256").update(png).digest("hex");
		if (!save && expected[name] !== results[name]) changed.push(name);
	}
	if (save) await writeFile(baseline, `${JSON.stringify(results, null, "\t")}\n`);
	assert.deepEqual(changed, [], "Review changed screenshots in docs/verification");
	console.log(cases.length, "visual cases");
}
export async function a11y(page) {
	const issues = new Set();
	for (const [i, c] of cases.entries()) {
		await scene(page, c, i);
		await page.addScriptTag({ path: createRequire(import.meta.url).resolve("axe-core/axe.min.js") });
		const violations = await page.evaluate(async () => {
			const result = await window.axe.run(
				{ include: ["[data-side-host]", "[role=dialog]", "[role=menu]"].filter((s) => document.querySelector(s)) },
				{ runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } },
			);
			return result.violations.map((v) => [
				v.impact,
				v.id,
				v.nodes[0].failureSummary,
				v.nodes[0].html.slice(0, 150),
			]);
		});
		for (const [impact, id, why, html] of violations) {
			const key = `${impact} ${id}`;
			if (!issues.has(key)) console.log(c[0], key, why, html);
			issues.add(key);
		}
	}
	console.log(cases.length, "axe scans");
	assert.deepEqual(
		[...issues].filter((x) => /^(critical|serious)/.test(x)),
		[],
	);
}
