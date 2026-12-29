export type Turn = {
	id: string;
	role: "user" | "assistant";
	content: string;
	excerpts?: string[];
	stopped?: boolean;
	cut?: boolean;
};
/** Where the reader is: which piece of text is at the top of the view, and how far from the top it starts. */
export type Place = { index: number; top: number };
export type Tab = {
	id: string;
	title: string;
	turns: Turn[];
	draft: string;
	excerpts: string[];
	busy: boolean;
	error?: string;
	/** The same question would fail again: it has to change first. */
	mustEdit?: boolean;
	closed: boolean;
	scroll?: Place;
};
/** The floating window: its size, and its distance from the column's right and bottom edges. */
export type Float = { right: number; bottom: number; width: number; height: number };
export type Layout = "split" | "expanded" | "mini";
