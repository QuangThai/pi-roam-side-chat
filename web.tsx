import { defineFacet } from "@earendil-works/pi-roam/v1";
import { useMe } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Bridge } from "./host/bridge.tsx";
import { registerMenu } from "./host/menu.tsx";
import { slashCompletion } from "./host/slash.tsx";
import { self } from "./plugin.ts";

function Entry(props: ComposerButtonProps) {
	const me = useMe();
	const { session, conversation } = props.where;
	if (me?.kind !== "person" || !session || !conversation) return null;
	const identity = JSON.stringify([me.person, session, conversation]);
	return <Bridge key={identity} identity={identity} {...props} />;
}
export default defineFacet((_host, facet) => {
	slashCompletion(facet);
	registerMenu(facet);
	composerPart(facet, { slot: "below", part: self.id("launch"), component: Entry });
});
