import { Popover as Base } from "@earendil-works/elanor-react";
import { useLayoutEffect, useState } from "react";
import { useSideStore as useRealStore } from "../../conversation/use-side-store.ts";

export * from "@earendil-works/elanor-icons-react";
export { Menu } from "@earendil-works/elanor-react";
export { createPortal } from "react-dom";
export const PageConnection = "connection";
export const useRegistry = () => window.fx.connection;
export const usePaneShown = () => true;
export const useSlash = () => {};
export const useMenuRequest = () => {};
export const useSnapshot = () => async () => "Synthetic snapshot";
export const useAsk = () => async (_, messages, signal, emit) => {
	const fx = window.fx;
	if (fx.answer) return emit(fx.answer);
	return new Promise((finish, reject) => {
		fx.pending.push({ messages, signal, emit, finish, fail: (msg) => reject(new Error(msg)) });
		signal.addEventListener("abort", () => finish(), { once: true });
	});
};
export const newSendId = () => crypto.randomUUID();
export const useMainAgent = () => ({
	busy: () => window.fx.working,
	async send(text, delivery, id) {
		window.fx.sent.push({ text, delivery, id });
		return window.fx.failure;
	},
});
export function usePopup() {
	const [open, onOpenChange] = useState(false);
	return { open, onOpenChange };
}
export const Popover = { ...Base, Root: ({ popup, ...props }) => <Base.Root {...popup} {...props} /> };

// Expose the committed store for synthetic updates without adding a test API to the plugin.
export function useSideStore(where, identity) {
	const store = useRealStore(where, identity);
	useLayoutEffect(() => {
		window.fx.store = store;
	}, [store]);
	return store;
}
