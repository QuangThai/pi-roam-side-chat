import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { ForumIcon, plugin } from "@earendil-works/pi-roam/v1/web";
import { useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { SessionParts, type SidePartProps, sidePart, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { useLayoutEffect, useRef } from "react";
import { labels } from "./slash.tsx";

const token = plugin("quangthai.side-chat").sidePart<undefined>("panel");
// A menu request has no draft or message. It may precede the transcript remount on phones.
const requests = new Map<string, object>();
const signal = new EventTarget();
export function useMenuRequest(session: string, conversation: string, ready: boolean, open: () => void) {
	const area = useSessionSide()?.area;
	const key = JSON.stringify([area, session, conversation]);
	useLayoutEffect(() => {
		if (!ready || !area) return;
		function consume() {
			if (requests.delete(key)) open();
		}
		signal.addEventListener("open", consume);
		consume();
		return () => signal.removeEventListener("open", consume);
	}, [key, area, ready, open]);
}
// The '+' registry creates a host tab. Hand off to our existing resizable panel rather
// than mounting a second chat, with a second snapshot, history and composer.
function Launch({ session, conversation }: SidePartProps<undefined>) {
	const area = useSessionSide()?.area;
	const tabs = useSessionTabs();
	const sent = useRef(false);
	useLayoutEffect(() => {
		const entry = tabs?.views.find((v) => v.kind === "part" && v.pane === `side:${token.part}`);
		if (sent.current || !area || !tabs || !entry?.shown) return;
		sent.current = true;
		const key = JSON.stringify([area, session, conversation]);
		const nonce = {};
		requests.set(key, nonce);
		queueMicrotask(() => tabs.close([entry.pane]));
		queueMicrotask(() => signal.dispatchEvent(new Event("open")));
		setTimeout(() => {
			if (requests.get(key) === nonce) requests.delete(key);
		}, 3000);
	}, [area, session, conversation, tabs]);
	return null;
}
export function registerMenu(facet: FacetSelf) {
	facet.contribute(SessionParts, [
		sidePart({
			token,
			title: labels.message("sideChatTitle"),
			icon: ForumIcon,
			component: Launch,
			opens: "menu",
			placement: "beside",
		}),
	]);
}
