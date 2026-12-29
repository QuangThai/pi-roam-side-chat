import { IconButton } from "@earendil-works/elanor-react";
import { ForumIcon, HistoryIcon, Menu } from "@earendil-works/pi-roam/v1/web";
import s from "./chat-menu.module.css";
import type { PanelProps } from "./props.ts";

/** The start of a text without the Markdown signs that say nothing on one line. */
const plain = (text = "") => text.slice(0, 200).replace(/^[#>\s-]+|[`*]+/g, "");

/** The session's other side chats, open or closed. Not shown while the tab row already shows them all. */
export function ChatMenu({ tabs, tab, select, crowded }: PanelProps & { crowded: boolean }) {
	const others = tabs.filter((t) => t.id !== tab.id);
	if (!others.some((t) => crowded || t.closed)) return null;

	return (
		<Menu.Root>
			<Menu.Trigger
				render={<IconButton hierarchy="tertiary" title="Other side chats" aria-label="Other side chats" />}
			>
				<HistoryIcon />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={6}>
					<Menu.Popup className={s.menu}>
						{others.map((t) => (
							<Menu.Item
								key={t.id}
								icon={t.closed ? <HistoryIcon /> : <ForumIcon />}
								title={t.title}
								onClick={() => select(t.id)}
							>
								<span className={s.pick}>
									<span>
										{t.closed ? "Reopen " : ""}
										{t.title}
									</span>
									<small>{plain(t.draft || t.turns.at(-1)?.content)}</small>
								</span>
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
