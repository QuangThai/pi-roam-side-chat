import { CopyButton, IconButton } from "@earendil-works/elanor-react";
import { CloseIcon, DescriptionIcon, Popover } from "@earendil-works/pi-roam/v1/web";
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
					<span>
						{text
							.trim()
							.slice(0, 80)
							.replace(/[\uD800-\uDBFF]$/, "")
							.replace(/\s+/g, " ")}
					</span>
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
