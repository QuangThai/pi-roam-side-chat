import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import { useLayoutEffect, useRef, useState } from "react";
import { useAsk } from "./client.ts";
import { useSnapshot } from "./snapshot.ts";
import { SideStore } from "./store.ts";

const remounts = new Map<string, ReturnType<SideStore["handOff"]>>();

/** The composer's store. What it held outlives an unmount for 1.5 s, for the same `identity` to take back. */
export function useSideStore(where: MentionWhere, identity: string): SideStore {
	const ask = useAsk();
	const snapshot = useSnapshot(where);
	const live = useRef({ ask, snapshot, where });
	useLayoutEffect(() => {
		live.current = { ask, snapshot, where };
	});
	const [store] = useState(
		() =>
			new SideStore(
				(signal) => live.current.snapshot(live.current.where, signal),
				(messages, signal, onText) => live.current.ask(live.current.where, messages, signal, onText),
			),
	);
	useLayoutEffect(() => {
		const restore = remounts.get(identity);
		remounts.delete(identity);
		restore?.(store);
		return () => {
			if (!store.get().tabs.length) {
				store.dispose();
				return;
			}
			const transfer = store.handOff();
			remounts.set(identity, transfer);
			setTimeout(() => {
				if (remounts.get(identity) === transfer) remounts.delete(identity);
			}, 1500);
		};
	}, [store, identity]);
	return store;
}
