import type { Turn } from "./types.ts";

const MAX_CHARS = 60_000;

/** What the side chat settled, as a message the main agent can act on: the request first, then the discussion. */
export function handoffText(request: string, context: string): string {
	return `${request.trim()}\n\nContext from a side chat:\n\n${context}`;
}

/** The discussion, oldest first. Spends the budget newest first and says so when it had to leave some out. */
export function handoffContext(turns: readonly Turn[], excerpts: readonly string[] = []): string {
	const parts: string[] = excerpts.map((text) => `Excerpt:\n${text}`);
	let room = MAX_CHARS - parts.join("\n\n").length;
	let left = false;
	for (let i = turns.length - 2; i >= 0; i -= 2) {
		const [question, answer] = [turns[i], turns[i + 1]];
		if (!answer.content.trim()) continue;
		const quoted = (question.excerpts ?? []).map((text) => `Excerpt:\n${text}\n\n`).join("");
		const partial = answer.stopped || answer.cut ? " (incomplete)" : "";
		const part = `${quoted}Question:\n${question.content}\n\nAnswer${partial}:\n${answer.content}`;
		if (part.length > room) {
			left = true;
			// The latest answer is the point of a hand-off: keep its start rather than send nothing.
			if (parts.length === excerpts.length && room > 1000) parts.unshift(`${part.slice(0, room)}…`.toWellFormed());
			break;
		}
		room -= part.length;
		parts.unshift(part);
	}
	if (left) parts.unshift("(Part of the discussion was too long to include.)");
	return parts.join("\n\n---\n\n");
}
