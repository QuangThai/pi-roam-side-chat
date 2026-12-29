import assert from "node:assert/strict";
import { it } from "node:test";
import { Tabs } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { pageStandIns } from "@earendil-works/pi-roam/v1/testing/page";
import { useRef } from "react";
import type { MainAgent } from "../conversation/main-agent.ts";
import type { Place, Tab } from "../conversation/types.ts";
import { useColumnLayout, useReturnFocus } from "../host/column.ts";
import { useTranscriptSelection } from "../host/selection.ts";
import { Composer } from "../panel/composer.tsx";
import { Excerpt } from "../panel/excerpt.tsx";
import type { PanelProps } from "../panel/props.ts";
import { HandOff, SendAnswer } from "../panel/send-to-main.tsx";
import { TabStrip } from "../panel/tab-strip.tsx";
import { Thread } from "../panel/thread.tsx";

type Sent = { text: string; delivery: string };
function agent(state: { working: boolean; failure?: string }) {
	const sent: Sent[] = [];
	const ids: string[] = [];
	const main: MainAgent = {
		busy: () => state.working,
		async send(text, delivery, id) {
			ids.push(id);
			if (state.failure) return state.failure;
			sent.push({ text, delivery });
		},
	};
	return { main, sent, ids };
}
const tab: Tab = {
	id: "t",
	title: "Side chat",
	turns: [
		{ id: "1", role: "user", content: "Which name?" },
		{ id: "2", role: "assistant", content: "Use total." },
	],
	draft: "",
	excerpts: [],
	busy: false,
	closed: false,
};
async function withPage(run: (page: Awaited<ReturnType<typeof pageStandIns>>) => Promise<void>) {
	const page = await pageStandIns({}, context);
	try {
		await run(page);
		assert.deepEqual(page.errors, []);
	} finally {
		await page.close(context);
	}
}
/** A panel whose main chat has this footer, as Pi draws it. */
function composer(patch: Partial<Tab>, calls: string[], footer = "") {
	const column = document.createElement("div");
	column.innerHTML = `<div data-main-foot><div data-composer-footer>${footer}</div></div>`;
	const props = {
		tab: { ...tab, ...patch },
		tabs: [],
		container: column,
		focusKey: 0,
		main: agent({ working: false }).main,
		send: () => calls.push("send"),
		stop: () => calls.push("stop"),
		setDraft: () => {},
		addExcerpt: () => {},
	} as unknown as PanelProps;
	return <Composer {...props} onSend={() => {}} />;
}
function touch(coarse: boolean) {
	const query = { matches: coarse, addEventListener() {}, removeEventListener() {} };
	window.matchMedia = (() => query) as unknown as typeof window.matchMedia;
}

it("sends an answer to main only once Send is pressed", () =>
	withPage(async ({ render, screen, user }) => {
		const { main, sent } = agent({ working: false });
		render(<SendAnswer main={main} text="Use total." onSent={() => {}} />);
		await user.click(await screen.findByRole("button", { name: "Send to main chat" }));
		await user.click(await screen.findByRole("button", { name: "Cancel" }));
		assert.deepEqual(sent, []);
		await user.click(await screen.findByRole("button", { name: "Send to main chat" }));
		await user.click(await screen.findByRole("button", { name: "Send" }));
		assert.deepEqual(sent, [{ text: "Use total.", delivery: "steer" }]);
	}));

it("asks again when a run began while the message was open", () =>
	withPage(async ({ render, screen, user }) => {
		const state = { working: false };
		const { main, sent } = agent(state);
		render(<SendAnswer main={main} text="Use total." onSent={() => {}} />);
		await user.click(await screen.findByRole("button", { name: "Send to main chat" }));
		state.working = true;
		await user.click(await screen.findByRole("button", { name: "Send" }));
		assert.deepEqual(sent, []);
		await user.click(await screen.findByRole("button", { name: "Queue" }));
		assert.deepEqual(sent, [{ text: "Use total.", delivery: "followUp" }]);
	}));

it("keeps a refused message open and repeats it under the same id", () =>
	withPage(async ({ render, screen, user }) => {
		const state: { working: boolean; failure?: string } = { working: false, failure: "Connection lost" };
		const { main, sent, ids } = agent(state);
		render(<SendAnswer main={main} text="Use total." onSent={() => {}} />);
		await user.click(await screen.findByRole("button", { name: "Send to main chat" }));
		await user.click(await screen.findByRole("button", { name: "Send" }));
		assert.equal((await screen.findByRole("alert")).textContent, "Connection lost");
		state.failure = undefined;
		await user.click(await screen.findByRole("button", { name: "Send" }));
		assert.equal(sent.length, 1);
		assert.equal(ids[0], ids[1]);
	}));

it("hands off the draft with the discussion", () =>
	withPage(async ({ render, screen, user }) => {
		const { main, sent } = agent({ working: false });
		render(<HandOff main={main} tab={{ ...tab, draft: "Rename it" }} onSent={() => {}} />);
		await user.click(await screen.findByRole("button", { name: "Hand off" }));
		await user.click(await screen.findByRole("button", { name: "Send" }));
		assert.match(
			sent[0].text,
			/^Rename it\n\nContext from a side chat:\n\nQuestion:\nWhich name\?\n\nAnswer:\nUse total\.$/,
		);
	}));

for (const [title, coarse, expected] of [
	["sends with Enter", false, ["send"]],
	["adds a line with Enter on a touch screen", true, []],
] as const)
	it(title, () =>
		withPage(async ({ render, screen, user }) => {
			touch(coarse);
			const calls: string[] = [];
			render(composer({ draft: "Why?" }, calls));
			await user.type(await screen.findByLabelText("Side chat question"), "{Enter}");
			assert.deepEqual(calls, expected);
		}),
	);

it("names main's model while the main chat is hidden", () =>
	withPage(async ({ render, screen }) => {
		touch(false);
		const footer =
			'<button data-providers-model-trigger style="visibility:hidden"><span data-providers-name>Model A</span><span>(Provider)</span></button>';
		render(composer({}, [], footer));
		assert.equal((await screen.findByTitle("Same model as main chat: Model A")).textContent, "Model A");
	}));

it("offers only tabs in the tab list, and closes them with Delete or a named button", () =>
	withPage(async ({ render, screen, user }) => {
		Element.prototype.scrollIntoView = () => {};
		const closed: string[] = [];
		const other = { ...tab, id: "u", title: "Second" };
		const props = { tab, tabs: [tab, other], close: (id: string) => closed.push(id) } as unknown as PanelProps;
		render(
			<Tabs.Root value={tab.id}>
				<TabStrip {...props} />
			</Tabs.Root>,
		);
		const list = await screen.findByRole("tablist");
		for (const button of list.querySelectorAll("button:not([role=tab])"))
			assert.equal(button.getAttribute("aria-hidden"), "true");
		await user.click(await screen.findByRole("button", { name: "Close Side chat" }));
		(await screen.findByRole("tab", { name: "Second" })).focus();
		let prevented = false;
		const onKey = (e: KeyboardEvent) => {
			prevented = e.defaultPrevented;
		};
		window.addEventListener("keydown", onKey);
		await user.keyboard("{Delete}");
		window.removeEventListener("keydown", onKey);
		// Closing moves the focus to the composer, where the same key press would delete from the draft.
		assert.ok(prevented);
		await user.click(list.querySelectorAll<HTMLElement>("button:not([role=tab])")[1]);
		assert.deepEqual(closed, ["t", "u", "u"]);
	}));

it("keeps the end or the reader's place when the width changes, and leaves the end only for the reader", () =>
	withPage(async ({ render, screen }) => {
		touch(false);
		const saved: (Place | undefined)[] = [];
		let resized = () => {};
		const before = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver")!;
		const Observer = class {
			constructor(run: () => void) {
				resized = run;
			}
			observe() {}
			unobserve() {}
			disconnect() {}
		};
		Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: Observer });
		try {
			const props = {
				tab,
				tabs: [tab],
				container: document.createElement("div"),
				focusKey: 0,
				main: agent({ working: false }).main,
				saveScroll: (_: string, place?: Place) => saved.push(place),
			} as unknown as PanelProps;
			render(<Thread {...props} />);
			const view = await screen.findByRole("region", { name: "Side chat messages" });
			const size = { scrollHeight: 1000, clientHeight: 400, clientWidth: 800 };
			for (const key of Object.keys(size) as (keyof typeof size)[])
				Object.defineProperty(view, key, { configurable: true, get: () => size[key] });
			let textTop = 690;
			const text = await screen.findByText("Use total.");
			text.getBoundingClientRect = () => new DOMRect(0, textTop - view.scrollTop, 100, 30);
			const scroll = (top: number) => {
				view.scrollTop = top;
				view.dispatchEvent(new Event("scroll"));
			};
			resized();
			scroll(600);
			// Wider for a moment: the browser moves the position back before the text wraps again.
			Object.assign(size, { clientWidth: 500, scrollHeight: 1500 });
			scroll(500);
			resized();
			assert.equal(view.scrollTop, 1500);
			scroll(1100);
			scroll(700);
			resized();
			assert.equal(view.scrollTop, 700);
			assert.deepEqual(saved, [undefined, undefined, { index: 1, top: -10 }]);
			// The same text stays at the top when what is above it wraps differently.
			textTop = 400;
			resized();
			assert.equal(view.scrollTop, 410);
		} finally {
			Object.defineProperty(globalThis, "ResizeObserver", before);
		}
	}));

it("goes back to the main chat only once the panel no longer covers it", () =>
	withPage(async ({ render, screen }) => {
		touch(false);
		const column = document.createElement("div");
		const layouts: (string | undefined)[] = [];
		const focus = () => layouts.push(column.dataset.sideLayout);
		function Host({ shown }: { shown: boolean }) {
			const returning = useRef(true);
			useColumnLayout(column, shown, "expanded", 45);
			useReturnFocus(returning, shown, focus);
			return <p>{shown ? "open" : "closed"}</p>;
		}
		render(<Host shown />);
		await screen.findByText("open");
		assert.deepEqual([layouts, column.dataset.sideLayout], [[], "expanded"]);
		render(<Host shown={false} />);
		await screen.findByText("closed");
		assert.deepEqual(layouts, [undefined]);
	}));

it("moves on to the question after adding an excerpt", () =>
	withPage(async ({ render, screen, user }) => {
		touch(false);
		render(composer({}, []));
		await user.click(await screen.findByRole("button", { name: "Add excerpt" }));
		await user.type(await screen.findByLabelText("Excerpt"), "abc");
		const [add] = (await screen.findAllByRole("button", { name: "Add excerpt" })).filter((b) => b.textContent);
		await user.click(add);
		const question = await screen.findByLabelText("Side chat question");
		for (let i = 0; i < 50 && document.activeElement !== question; i++) await new Promise((r) => setTimeout(r, 20));
		assert.equal(document.activeElement, question);
	}));

it("keeps the button beside the selected text as the main chat scrolls, and hides it with the text", () =>
	withPage(async ({ render, screen }) => {
		const column = document.createElement("div");
		column.innerHTML = "<div data-transcript><p>words</p></div>";
		document.body.append(column);
		const [transcript] = column.children;
		transcript.getBoundingClientRect = () => new DOMRect(0, 40, 800, 700);
		let top = 300;
		const range = Range.prototype.getBoundingClientRect;
		Range.prototype.getBoundingClientRect = () => new DOMRect(100, top, 50, 20);
		function Host() {
			const [selection] = useTranscriptSelection(column, true);
			return <p>{selection ? `at ${selection.y}` : "none"}</p>;
		}
		try {
			render(<Host />);
			await screen.findByText("none");
			window.getSelection()?.selectAllChildren(transcript);
			document.dispatchEvent(new Event("selectionchange"));
			await screen.findByText("at 262");
			top = 500;
			transcript.dispatchEvent(new Event("scroll"));
			await screen.findByText("at 462");
			top = 900;
			transcript.dispatchEvent(new Event("scroll"));
			await screen.findByText("none");
		} finally {
			Range.prototype.getBoundingClientRect = range;
			column.remove();
		}
	}));

it("names an excerpt by its first words and previews all of it", () =>
	withPage(async ({ render, screen, user }) => {
		render(<Excerpt text={"  const total =\n\tsum(items);"} />);
		await user.click(await screen.findByRole("button", { name: "const total = sum(items);" }));
		const dialog = await screen.findByRole("dialog");
		assert.equal(dialog.querySelector("pre")?.textContent, "  const total =\n\tsum(items);");
	}));

for (const [title, patch, expected] of [
	["offers Continue under a stopped reply", { turns: [tab.turns[0], { ...tab.turns[1], stopped: true }] }, "Continue"],
	["offers Retry after a failure", { error: "Connection lost", draft: "Why?" }, "Retry"],
	["offers neither for a question that must change", { error: "Too long", draft: "Why?", mustEdit: true }, undefined],
] as const)
	it(title, () =>
		withPage(async ({ render, screen, user }) => {
			touch(false);
			let asked = 0;
			const props = {
				tab: { ...tab, ...patch } as Tab,
				tabs: [tab],
				container: document.createElement("div"),
				focusKey: 0,
				main: agent({ working: false }).main,
				saveScroll: () => {},
				retry: () => {
					asked++;
				},
			} as unknown as PanelProps;
			render(<Thread {...props} />);
			await screen.findByRole("region", { name: "Side chat messages" });
			const offered = screen.queryAllByRole("button", { name: /^(Continue|Retry)$/ });
			assert.deepEqual(
				offered.map((b) => b.textContent),
				expected ? [expected] : [],
			);
			if (offered[0]) await user.click(offered[0]);
			assert.equal(asked, expected ? 1 : 0);
		}),
	);
