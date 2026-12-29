import type { MainAgent } from "../conversation/main-agent.ts";
import type { Float, Layout, Place, Tab } from "../conversation/types.ts";

export interface PanelProps {
	tabs: Tab[]; // includes closed tabs for history
	tab: Tab;
	layout: Layout;
	ratio: number;
	float: Float;
	/** No room to split: full width is the only docked view. */
	narrow: boolean;
	container: HTMLElement;
	focusKey: number;
	resize(ratio: number): void;
	setFloat(float: Float): void;
	setLayout(layout: Layout): void;
	select(id: string): void;
	close(id: string): void;
	create(): void;
	hide(): void;
	setDraft(text: string): void;
	removeExcerpt(index: number): void;
	addExcerpt(text: string): void;
	send(): void;
	stop(): void;
	retry(): void;
	main: MainAgent;
	/** Something went to the main chat; `handedOff` is the tab whose draft went with it. */
	sentToMain(handedOff?: Tab): void;
	/** No `place`: the reader is at the end. */
	saveScroll(id: string, place?: Place): void;
}
