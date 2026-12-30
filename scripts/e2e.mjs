import "./runtime.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Never attach to a personal browser profile or save lab credentials.
const browser = await chromium.launch({ channel: process.env.SIDE_CHAT_BROWSER || "chrome", headless: false });
try {
	const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
	page.setDefaultTimeout(8000);
	await page.goto("http://localhost:18465/");
	console.log(
		"In the new window, sign in to the local lab and open one wide session within 2 minutes. No messages will be sent.",
	);
	await page.locator("[data-side-launch]").waitFor({ state: "attached", timeout: 120000 });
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
	console.log("PASS: shortcut, keyboard resize, layouts, tabs, draft recovery");
} finally {
	await browser.close();
}
