import assert from "node:assert/strict";

export async function flows(page) {
	const panel = page.getByRole("complementary", { name: "Side chat" });
	const input = page.getByLabel("Side chat question");
	const main = page.locator("#main");
	const history = panel.getByRole("region");
	const divider = panel.getByRole("separator");
	const tabs = panel.getByRole("tab");
	const button = (name) => page.getByRole("button", { name, exact: true });
	const click = (name) => button(name).click();
	const open = async () => {
		await main.press("Control+;");
		await input.waitFor();
	};
	async function scenario(name, run, start = open) {
		try {
			await page.reload();
			await page.locator("[data-side-launch]").waitFor({ state: "attached" });
			await start?.();
			await run();
			console.log(`ok - ${name}`);
		} catch (cause) {
			throw new Error(name, { cause });
		}
	}
	async function ask(text = "Plan?") {
		await input.fill(text);
		await input.press("Enter");
		await page.waitForFunction(() => window.fx.pending.length);
	}
	const emit = (text) => page.evaluate((s) => window.fx.pending.at(-1).emit(s), text);
	async function complete() {
		await emit("Use blue.");
		await page.evaluate(() => window.fx.pending.at(-1).finish());
		await button("Hand off").waitFor();
	}
	async function drag(handle, dx, dy) {
		const box = await handle.boundingBox();
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + dx, y + dy, { steps: 5 });
		await page.mouse.up();
	}

	await scenario("shortcut focuses without duplicating; Escape returns focus", async () => {
		await input.fill("keep me");
		await input.press("Control+;");
		assert.equal(await tabs.count(), 1);
		await page.keyboard.press("Escape");
		await main.and(page.locator(":focus")).waitFor();
		await open();
		assert.equal(await input.inputValue(), "keep me");
		assert(await input.evaluate((node) => node.matches(":focus")));
	});
	await scenario("expanded Escape restores split before hiding", async () => {
		await click("Expand to full width");
		await button("Show session").waitFor();
		await page.keyboard.press("Escape");
		await divider.waitFor();
		assert(await main.isVisible());
	});
	await scenario("split tracks pointer and arrow keys", async () => {
		const before = await panel.boundingBox();
		await drag(divider, -130, 0);
		const after = await panel.boundingBox();
		assert(Math.abs(after.width - before.width - 130) < 2);
		await divider.press("ArrowRight");
		assert(Math.abs((await panel.boundingBox()).width - after.width + 16) < 2);
	});
	await scenario("floating move, resize, reset and dock", async () => {
		await click("Minimize to floating window");
		const grip = button("Move floating chat");
		const initial = await panel.boundingBox();
		await drag(grip, -120, -60);
		const moved = await panel.boundingBox();
		assert.equal(moved.x, initial.x - 120);
		assert.equal(moved.y, initial.y - 60);
		await drag(divider, -64, -32);
		const resized = await panel.boundingBox();
		assert.equal(resized.width, initial.width + 64);
		assert.equal(resized.height, initial.height + 32);
		await grip.press("Enter");
		assert.equal((await panel.boundingBox()).x, initial.x - 64);
		await click("Restore split view");
		assert.equal(await panel.getAttribute("data-layout"), "split");
	});
	await scenario("Shift+Enter and IME Enter do not submit", async () => {
		await input.fill("first");
		await input.press("Shift+Enter");
		await input.pressSequentially("second");
		await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
		assert.equal(await input.inputValue(), "first\nsecond");
		await click("Send");
		assert.equal(await history.getByRole("article", { name: "You" }).textContent(), "first\nsecond");
	});
	await scenario(
		"selection becomes a removable, literal excerpt",
		async () => {
			const selected = await page.locator("#column > [data-transcript]").evaluate((el) => {
				window.getSelection().selectAllChildren(el);
				return window.getSelection().toString().trim();
			});
			await click("Ask in side chat");
			await panel.getByTitle("Preview excerpt").click();
			assert.equal((await page.locator("pre").innerText()).trim(), selected);
			await click("Close preview");
			await click("Remove excerpt");
			assert(await button("Send").isDisabled());
		},
		null,
	);
	await scenario("stream continues hidden without consuming the next draft", async () => {
		await ask();
		await input.fill("later");
		await input.press("Enter");
		await click("Hide side chat");
		await emit("ready");
		await open();
		await history.getByText("ready", { exact: true }).waitFor();
		assert.equal(await input.inputValue(), "later");
		assert.equal(await page.evaluate(() => window.fx.pending.length), 1);
	});
	await scenario("stop before text restores drafts and rejects late output", async () => {
		await ask();
		await input.fill("more");
		await click("Stop");
		await emit("too late");
		assert(await page.evaluate(() => window.fx.pending[0].signal.aborted));
		assert.equal(await input.inputValue(), "Plan?\nmore");
		assert.equal(await history.getByRole("article").count(), 0);
	});
	await scenario("stop after text preserves a partial answer", async () => {
		await ask();
		await emit("partial");
		await click("Stop");
		await history.getByText("Stopped").waitFor();
		assert.match(await history.innerText(), /partial/);
		assert.equal(await input.inputValue(), "");
	});
	await scenario("failed request retries exactly once", async () => {
		await ask();
		await page.evaluate(() => window.fx.pending[0].fail("offline"));
		await panel.getByRole("alert").waitFor();
		assert.equal(await input.inputValue(), "Plan?");
		await click("Retry");
		await page.waitForFunction(() => window.fx.pending.length === 2);
		await complete();
		assert.equal(await history.getByRole("article").count(), 2);
		assert.equal(await panel.getByRole("alert").count(), 0);
	});
	await scenario("lost stream marks incomplete without resubmitting", async () => {
		await ask();
		await emit("fragment");
		await page.evaluate(() => window.fx.pending[0].fail("disconnected"));
		await history.getByText("Incomplete reply").waitFor();
		assert.match(await history.innerText(), /fragment/);
		assert.equal(await button("Retry").count(), 0);
	});
	await scenario("Delete closes a draft and history reopens it", async () => {
		await input.fill("original");
		await click("New side chat");
		await input.fill("other draft");
		await tabs.last().press("Delete");
		assert.equal(await input.inputValue(), "original");
		await click("Other side chats");
		await page.getByRole("menuitem", { name: /Reopen/ }).click();
		assert.equal(await input.inputValue(), "other draft");
	});
	await scenario("background reply stays in its own tab", async () => {
		await ask();
		await click("New side chat");
		await emit("background");
		assert.equal(await history.getByRole("article").count(), 0);
		await tabs.first().click();
		await history.getByText("background").waitFor();
	});
	await scenario("session switch aborts and isolates pending messages", async () => {
		await ask("private");
		await page.evaluate(() => window.fx.mount("other-session"));
		await panel.waitFor({ state: "hidden" });
		await emit("late");
		await open();
		assert(await page.evaluate(() => window.fx.pending[0].signal.aborted));
		assert.equal(await history.getByRole("article").count(), 0);
		assert.equal(await input.inputValue(), "");
	});

	const scrollTop = () => history.evaluate((el) => el.scrollTop);
	async function scrollBack() {
		await page.evaluate(() => window.fx.seed(24));
		await history.hover();
		await page.mouse.wheel(0, -450);
		await button("Jump to latest").waitFor();
	}
	await scenario("wheel position survives tab switches and hiding", async () => {
		await scrollBack();
		const top = await scrollTop();
		assert(top > 0);
		await click("New side chat");
		await tabs.first().click();
		assert(Math.abs((await scrollTop()) - top) <= 1);
		await click("Hide side chat");
		await open();
		assert(Math.abs((await scrollTop()) - top) <= 1);
	});
	await scenario("stream respects scrollback until jump to latest", async () => {
		await ask();
		const text = "paragraph\n\n".repeat(60);
		await emit(text);
		await history.hover();
		await page.mouse.wheel(0, -400);
		await button("Jump to latest").waitFor();
		const top = await scrollTop();
		await emit(`${text}${text}end`);
		await history.getByText("end", { exact: true }).waitFor();
		assert.equal(await scrollTop(), top);
		await click("Jump to latest");
		assert(await history.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 2));
	});

	await scenario("resizing while reading preserves the top paragraph", async () => {
		await scrollBack();
		const first = () =>
			history.evaluate((el) => {
				const top = el.getBoundingClientRect().top;
				return [...el.querySelectorAll("article")].find((article) => article.getBoundingClientRect().bottom > top)
					?.textContent;
			});
		const before = await first();
		assert(before);
		await drag(divider, 180, 0);
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
		assert.equal(await first(), before);
	});
	await scenario("floating position and size clamp to the column", async () => {
		await click("Minimize to floating window");
		await drag(button("Move floating chat"), 1000, 900);
		const box = await panel.boundingBox();
		assert.equal(box.x + box.width, 1366);
		assert.equal(box.y + box.height, 768);
		await drag(divider, -1800, -900);
		const full = await panel.boundingBox();
		assert.deepEqual(full, { x: 0, y: 0, width: 1366, height: 768 });
	});
	const instruction = page.getByLabel("What the main agent should do");
	const sent = () => page.evaluate(() => window.fx.sent);
	async function preview() {
		await ask();
		await complete();
		await input.fill("Apply it");
		await click("Hand off");
		await instruction.waitFor();
	}
	await scenario("preview shows context and cancel keeps draft private", async () => {
		await preview();
		assert.equal(await instruction.inputValue(), "Apply it");
		await page.locator("summary").click();
		assert.match(await page.locator("pre").innerText(), /Plan\?[\s\S]*Use blue/);
		await click("Cancel");
		assert.deepEqual(await sent(), []);
		assert.equal(await input.inputValue(), "Apply it");
	});
	await scenario("expanded handoff delivers edited request and returns to main", async () => {
		await click("Expand to full width");
		await preview();
		await instruction.fill("Use this");
		await page.getByText("Send", { exact: true }).click();
		await panel.waitFor({ state: "hidden" });
		const messages = await sent();
		assert.equal(messages.length, 1);
		assert.equal(messages[0].text, "Use this\n\nContext from a side chat:\n\nQuestion:\nPlan?\n\nAnswer:\nUse blue.");
		await open();
		assert.equal(await input.inputValue(), "");
	});
	await scenario("new main run requires explicit queue choice", async () => {
		await preview();
		await page.evaluate(() => {
			window.fx.working = true;
		});
		await page.getByText("Send", { exact: true }).click();
		await button("Queue").waitFor();
		assert.deepEqual(await sent(), []);
		await click("Queue");
		await button("Queued").waitFor();
		assert.equal((await sent())[0].delivery, "followUp");
	});
	await scenario("failed steer preserves draft and retries with the same id", async () => {
		await page.evaluate(() => {
			window.fx.working = true;
			window.fx.failure = "try again";
		});
		await preview();
		await click("Send now");
		await page.getByRole("alert").waitFor();
		assert.equal(await input.inputValue(), "Apply it");
		await page.evaluate(() => {
			window.fx.failure = "";
		});
		await click("Send now");
		await button("Sent").waitFor();
		const [first, second] = await sent();
		assert.equal(first.delivery, "steer");
		assert(first.id);
		assert.deepEqual(second, first);
	});
	await scenario("empty response restores Unicode draft", async () => {
		await ask("Vì sao? 🧪");
		await page.evaluate(() => window.fx.pending[0].finish());
		assert.match(await page.getByRole("alert").innerText(), /No response/);
		assert.equal(await input.inputValue(), "Vì sao? 🧪");
		assert.equal(await history.getByRole("article").count(), 0);
	});
	await scenario("reconnect then timeout recovers both drafts", async () => {
		await page.evaluate(() => {
			window.fx.connection = "offline";
		});
		await ask();
		const status = panel.getByRole("status");
		assert.match(await status.textContent(), /Reconnecting/);
		await page.evaluate(() => {
			window.fx.connection = "connected";
		});
		await input.fill("next");
		assert.match(await status.textContent(), /Answering/);
		await page.evaluate(() => window.fx.pending[0].fail("The model took too long to respond."));
		await button("Retry").waitFor();
		assert.equal(await input.inputValue(), "Plan?\nnext");
	});
	await scenario("oversized excerpt is never submitted and remains removable", async () => {
		await page.evaluate(() => window.fx.store.addExcerpt("x".repeat(128000)));
		await input.fill("small");
		await click("Send");
		assert.match(await page.getByRole("alert").innerText(), /too long/);
		assert.equal(await button("Retry").count(), 0);
		assert.equal(await page.evaluate(() => window.fx.pending.length), 0);
		await click("Remove excerpt");
		assert.equal(await input.inputValue(), "small");
	});
	await scenario("excerpt chip never splits an emoji at its preview limit", async () => {
		await page.evaluate(() => window.fx.store.addExcerpt(`${"x".repeat(79)}🧪`));
		assert(await page.getByTitle("Preview excerpt").evaluate((el) => el.textContent.isWellFormed()));
	});
	await scenario("keyboard focus and independent tab drafts across column breakpoint", async () => {
		await input.fill("first");
		await input.press("Shift+Tab");
		assert(await history.evaluate((el) => el.matches(":focus-visible")));
		await page.keyboard.press("Tab");
		assert(await input.evaluate((el) => el.matches(":focus")));
		await click("New side chat");
		await input.fill("second");
		await tabs.nth(1).press("ArrowLeft");
		await tabs.first().press("Enter");
		assert.equal(await input.inputValue(), "first");
		for (const width of [739, 740, 741]) {
			await page.locator("#column").evaluate((el, n) => {
				el.style.width = `${n}px`;
			}, width);
			await page.locator(`[data-layout=${width < 740 ? "expanded" : "split"}]`).waitFor();
			assert.equal(await input.inputValue(), "first");
		}
		await click("Other side chats");
		await page.getByRole("menuitem").filter({ hasText: "second" }).click();
		assert.equal(await input.inputValue(), "second");
	});
	await scenario("touch Enter adds a line, explicit Send starts one request", async () => {
		const cdp = await page.context().newCDPSession(page);
		try {
			await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
			await page.waitForFunction(() => matchMedia("(pointer: coarse)").matches);
			await input.fill("touch");
			await input.press("Enter");
			assert.equal(await input.inputValue(), "touch\n");
			await click("Send");
			await button("Stop").waitFor();
			assert.equal(await page.evaluate(() => window.fx.pending.length), 1);
		} finally {
			await cdp.detach();
		}
	});
}
