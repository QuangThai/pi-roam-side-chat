import { Button, CopyButton, IconButton, TextArea } from "@earendil-works/elanor-react";
import { AddIcon, CloseIcon, DescriptionIcon, Popover, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type RefObject, useRef, useState } from "react";
import { Action } from "./action.tsx";
import s from "./excerpt.module.css";

// Reuse this in either composer. The preview is the literal text being attached, including Markdown delimiters.
export function Excerpt({ text, remove }: { text: string; remove?: () => void }) {
	return (
		<span className={s.chip}>
			<Popover.Root modal>
				<Popover.Trigger className={s.preview} title="Preview excerpt">
					<DescriptionIcon />
					{/* Its first words, to tell one from another. */}
					<span>{text.trim().slice(0, 80).replace(/\s+/g, " ")}</span>
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner side="top" align="start" sideOffset={6} collisionAvoidance={{ align: "shift" }}>
						<Popover.Popup className={s.popup}>
							<div className={s.row}>
								<Popover.Title>Excerpt</Popover.Title>
								<CopyButton value={text} />
								<Popover.Close render={<IconButton aria-label="Close preview" hierarchy="tertiary" />}>
									<CloseIcon />
								</Popover.Close>
							</div>
							{/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it. */}
							<pre tabIndex={0} className={s.literal}>
								{text}
							</pre>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
			{remove && (
				<Action label="Remove excerpt" run={remove}>
					<CloseIcon />
				</Action>
			)}
		</span>
	);
}

/** Adding one moves on to `question`; closing goes back to the button. */
export function AddExcerpt({
	add,
	question,
}: {
	add: (text: string) => void;
	question: RefObject<HTMLElement | null>;
}) {
	const added = useRef(false);
	const popup = usePopup();
	const [text, setText] = useState("");
	return (
		<Popover.Root popup={popup} modal>
			<Popover.Trigger render={<IconButton title="Add excerpt" aria-label="Add excerpt" hierarchy="tertiary" />}>
				<AddIcon />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="top" align="start" sideOffset={10} collisionAvoidance={{ align: "shift" }}>
					<Popover.Popup
						className={s.popup}
						finalFocus={() => {
							const next = added.current ? question.current : true;
							added.current = false;
							return next;
						}}
					>
						<Popover.Title>Add excerpt</Popover.Title>
						<TextArea
							rows={5}
							className={s.paste}
							value={text}
							onChange={(e) => setText(e.target.value)}
							placeholder="Paste text to include with your question"
							aria-label="Excerpt"
						/>
						<div className={s.row}>
							<Button
								hierarchy="tertiary"
								onClick={() => {
									setText("");
									popup.onOpenChange(false);
								}}
							>
								Cancel
							</Button>
							<Button
								disabled={!text.trim()}
								onClick={() => {
									add(text);
									added.current = true;
									setText("");
									popup.onOpenChange(false);
								}}
							>
								Add excerpt
							</Button>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
