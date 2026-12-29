export type Turn = {
	id: string;
	role: "user" | "assistant";
	content: string;
	excerpts?: string[];
	stopped?: boolean;
	cut?: boolean;
};
export type Tab = {
	id: string;
	title: string;
	turns: Turn[];
	draft: string;
	excerpts: string[];
	busy: boolean;
	error?: string;
	closed: boolean;
	scroll?: number;
};
export type Layout = "split" | "expanded" | "mini";
