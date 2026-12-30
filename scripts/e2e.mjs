import "./runtime.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright-core";

// Require this checkout's lab, not just an arbitrary listener on the expected port.
const status = spawnSync(process.execPath, ["scripts/lab.mjs", "status"], { stdio: "ignore", timeout: 15000 });
if (status.status !== 0)
	throw Error("Lab unavailable. Check npm run lab -- status and start the isolated lab on port 18465.");
// Never attach to a personal browser profile or save lab credentials.
const browser = await chromium.launch({ channel: process.env.SIDE_CHAT_BROWSER || "chrome", headless: false });
try {
	const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
	page.setDefaultTimeout(8000);
	const labOrigins = new Set(["http://localhost:18465", "http://127.0.0.1:18465", "http://[::1]:18465"]);
	await page.route("**/*", (route) =>
		labOrigins.has(new URL(route.request().url()).origin) ? route.continue() : route.abort(),
	);
	await page.goto("http://localhost:18465/");
	console.log(
		"In the new window, sign in to the local lab and open one wide session within 2 minutes. No messages will be sent.",
	);
	await page.locator("[data-side-launch]").waitFor({ state: "attached", timeout: 120000 });
	assert(labOrigins.has(new URL(page.url()).origin), "Use the local lab only");
	await page.locator("[data-transcript]").waitFor({ state: "visible" });
	await page.evaluate(() => document.activeElement?.blur());
	await page.keyboard.press("Control+;");
	const panel = page.getByRole("complementary", { name: "Side chat", exact: true });
	const button = (name) => panel.getByRole("button", { name, exact: true });
	const draft = panel.getByRole("textbox", { name: "Side chat question" });
	const layout = async (name) => {
		await page.locator(`[data-side-host] [data-layout="${name}"]`).waitFor();
	};
	await layout("split");
	await draft.fill("Local unsent draft");
	const divider = panel.getByRole("separator", { name: "Resize side chat" });
	const before = await divider.getAttribute("aria-valuenow");
	await divider.press("ArrowLeft");
	await page.waitForFunction(
		(old) => document.querySelector('[aria-label="Resize side chat"]')?.getAttribute("aria-valuenow") !== old,
		before,
	);
	assert.notEqual(await divider.getAttribute("aria-valuenow"), before);
	await button("Expand to full width").click();
	await layout("expanded");
	await button("Minimize to floating window").click();
	await layout("mini");
	await button("Restore split view").click();
	await layout("split");
	await button("New side chat").click();
	const tabs = panel.getByRole("tab");
	await tabs.nth(1).waitFor();
	assert.equal(await draft.inputValue(), "");
	await tabs.nth(1).press("Delete");
	await tabs.nth(1).waitFor({ state: "detached" });
	assert.equal(await draft.inputValue(), "Local unsent draft");
	await draft.press("Escape");
	await panel.waitFor({ state: "hidden" });
	await page.keyboard.press("Control+;");
	assert.equal(await draft.inputValue(), "Local unsent draft");
	await page.setViewportSize({ width: 390, height: 844 });
	await layout("expanded");
	assert.equal(await draft.inputValue(), "Local unsent draft");
	await page.setViewportSize({ width: 1600, height: 960 });
	await layout("split");
	assert.equal(await draft.inputValue(), "Local unsent draft");
	if (process.argv.includes("--menu")) {
		await draft.press("Escape");
		await panel.waitFor({ state: "hidden" });
		console.log("Within one minute, choose + → Side chat in the same lab session.");
		await panel.waitFor({ timeout: 60000 });
		assert.equal(await draft.inputValue(), "Local unsent draft");
		console.log("PASS: operator-assisted reopen");
	}
	console.log("PASS: shortcut, keyboard resize, layouts, tabs, responsive draft recovery");
} finally {
	await browser.close();
}
