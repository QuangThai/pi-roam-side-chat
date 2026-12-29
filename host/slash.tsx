import { Composer } from "@earendil-works/elanor-react";
import { type FacetSelf, Translations } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { composerPart, type TextSourceProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useEffectEvent } from "react";
import { self } from "../plugin.ts";
import { available, listen, lookup } from "./slash-bridge.ts";

export const labels = self.messages({
	en: {
		sideChatTitle: "Side chat",
		sideChatHint: "Ask a question outside the main conversation",
	},
});

export function slashCompletion(facet: FacetSelf) {
	facet.contribute(Translations, labels.translations);
	composerPart(facet, {
		slot: "suggestions",
		part: self.id("side-commands"),
		trigger: { character: "/", position: "start" },
		completes: { kind: "text", title: labels.message("sideChatTitle"), source: Commands },
	});
}

function Commands({ where, query, report }: TextSourceProps) {
	const actions = Composer.useActions();
	const { t } = useMessages(labels);
	const hint = t("sideChatHint");
	useEffect(() => {
		const enabled = where.session && where.conversation && available(lookup(actions));
		const items = enabled
			? ["btw", "side"].flatMap((label) => {
					const score = rankLabel(query, label);
					return score > 0 ? [{ key: label, label, hint, score, insert: `/${label} ` }] : [];
				})
			: [];
		report({ query, items, done: true });
	}, [actions, where.session, where.conversation, hint, query, report]);
	return null;
}

/** Mount in an always-present composer part. Does nothing on a stock Pi. */
export function useSlash(onQuestion: (question: string) => boolean) {
	const actions = Composer.useActions();
	const accept = useEffectEvent(onQuestion);
	useEffect(() => {
		const bridge = lookup(actions);
		if (bridge) return listen(bridge, accept);
	}, [actions]);
}
