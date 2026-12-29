import {
	CodeBlock,
	imageLinks,
	Markdown,
	type MarkdownCodeBlockProps,
	type MarkdownHeadingProps,
	useMarkdownBlockOpen,
} from "@earendil-works/elanor-markdown/react";
import { Button, CopyButton, Heading } from "@earendil-works/elanor-react";
import { memo } from "react";
import type { Turn } from "../conversation/types.ts";
import { Excerpt } from "./excerpt.tsx";
import s from "./message.module.css";
import type { PanelProps } from "./props.ts";
import { SendAnswer } from "./send-to-main.tsx";

// Main's answers start headings one level down and at a chat's size (Pi's answer-markdown.tsx). Match both.
const LEVEL = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6 } as const;
const SIZE = { 1: 4, 2: 5, 3: 6, 4: 6, 5: 6, 6: 6 } as const;
function AnswerHeading({ depth, children }: MarkdownHeadingProps) {
	return (
		<Heading level={LEVEL[depth]} size={SIZE[depth]} dir="auto">
			{children}
		</Heading>
	);
}
// Color a block once it is whole, not on every delta.
function AnswerCode(props: MarkdownCodeBlockProps) {
	// Inkwell heads a block with this attribute, which it writes only for main's answers.
	const named = { "data-quangthai-language": props.language || undefined };
	return <CodeBlock {...props} {...named} language={useMarkdownBlockOpen() ? null : props.language} />;
}
const components = { ...imageLinks, heading: AnswerHeading, codeBlock: AnswerCode };

// Compare primitive content, not mutable store objects. Draft changes must not reparse completed answers.
const Answer = memo(function Answer({ text, writing }: { text: string; writing: boolean }) {
	// The attribute gives this text what themes give main's answers: code headers, table tools, phone spacing.
	return (
		<div data-transcript-markdown="">
			<Markdown breaks components={components} text={text} writing={writing} />
		</div>
	);
});

/** Redrawn only for its own turn: typing a draft or streaming another answer leaves it alone. */
export const Message = memo(function Message({
	turn,
	writing,
	main,
	onSent,
	onContinue,
}: {
	turn: Turn;
	writing: boolean;
	main: PanelProps["main"];
	onSent: () => void;
	/** Asks for the rest of a stopped or cut-off reply. */
	onContinue?: () => void;
}) {
	const { content, role, stopped, cut } = turn;
	return (
		<article aria-label={role === "user" ? "You" : "Pi"} className={role === "user" ? s.question : s.answer}>
			{role === "user" ? (
				<>
					{!!turn.excerpts?.length && (
						<div className={s.quoted}>
							{turn.excerpts.map((text, index) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a sent message's excerpts never change.
								<Excerpt key={index} text={text} />
							))}
						</div>
					)}
					{content && <div dir="auto">{content}</div>}
				</>
			) : (
				<>
					{content && <Answer text={content} writing={writing} />}
					{writing && !content && <Waiting />}
					{(stopped || cut) && (
						<div className={s.ended}>
							<small className={s.muted}>{cut ? "Incomplete reply" : "Stopped"}</small>
							{onContinue && (
								<Button hierarchy="secondary" onClick={onContinue}>
									Continue
								</Button>
							)}
						</div>
					)}
					{content && !writing && (
						<div className={s.actions}>
							<CopyButton value={content} title="Copy" />
							<SendAnswer main={main} text={content} onSent={onSent} />
						</div>
					)}
				</>
			)}
		</article>
	);
});
export function Waiting() {
	return (
		<span className={s.wait} aria-hidden="true">
			•••
		</span>
	);
}
