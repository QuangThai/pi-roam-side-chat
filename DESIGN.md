---
version: alpha
name: Side Chat
description: A second conversation in the same Pi session surface.
omitted:
  - section: colors
    reason: Pi Roam supplies theme-dependent Elanor semantic colors at runtime.
typography:
  sans:
    fontFamily: 'var(--semantic-font-family-ui)'
  mono:
    fontFamily: 'var(--semantic-font-family-code)'
rounded:
  sm: 8px
  md: 14px
  lg: 16px
spacing:
  page-max: 46rem
  section-gap: 1.75rem
components:
  button: {}
  tabs: {}
  composer: {}
  excerpt: {}
---

# Side Chat Design System

## Overview

A working margin for Pi users asking a separate question without interrupting a task. The distinguishing detail is the excerpt: a small, inspectable piece of one conversation that can travel to another without sending it. Use English product labels as in the supplied reference, retain multilingual input verbatim and never treat an IME commit as Send. Desktop split is the reference scene; the floating and narrow views must still support a full exchange.

## Colors

Pi Roam's loaded Elanor theme owns all colors and typography. `panel/panel.module.css` maps canvas → surface, secondary fill → tone, primary/secondary text → ink/quiet, secondary border → edge and focus ring → focus. Check these roles against the active theme rather than matching screenshot RGB values. Use the native primary action for Send and negative text for an inline failure.

## Typography

Use Pi UI primary for questions and composer, secondary for controls, tertiary for incidental state. Answers belong to Elanor Markdown with its own prose, code, lists and table settings. Match main answers: headings start at level 2 and size 4, the UI face, and the `data-transcript-markdown` hook that themes style. Do not set code sizes here. A literal excerpt uses code secondary so formatting marks stay visible.

## Layout

The host allocates the session split. The top tab rail and bottom composer stay in place while history alone scrolls. Center content within page-max. Set the section-gap between a question and its answer (less in the floating panel and on phones). Keep an answer and the next question as far apart as in the main chat: about 3rem from text to bubble, 4rem on phones, with the answer's actions in between. Cap a question at 30rem, as in the main chat. Reserve the scrollbar's room so history and composer share both edges. Start the first answer action on the text edge. Fade history for 1rem above the composer. Right-align the question and leave answers full width. Tabs shrink before they scroll, fade where the row goes on, and the active tab keeps its title, up to 11.25rem, and always shows its close button. The tab list exposes only tabs: Delete closes the focused one, and a visually hidden button closes the open one for assistive technology. Show Other side chats only when it holds a chat the row does not show: a closed one, or a tab out of view. Keep the return action reachable. Where there is no room to split, drop the return action from full width: Hide does the same.

## Elevation & Depth

Use a hairline between panes and reserve shadows for the floating panel and jump-to-latest control. Take shadows from the theme or Pi's semantic tokens. Pi's popover and menu portals own overlay placement; portaled content cannot see the panel's own variables. Open a confirmation over the side chat, not over the main chat, and let its field grow with the text. In a low window the texts shrink before the buttons leave the view. Never apply a second background to assistant prose.

## Shapes

Use sm for selected tabs and excerpts, md for questions and floating panel, lg for the growing composer. Keep Pi's own action geometry.

## Components

- Elanor Tabs holds open branches. Other side chats shows previews and closed branches. Hiding and closing are distinct from deleting.
- Use Pi web icons in labeled Elanor buttons. Keep hover, focus, pressed, disabled and copy feedback native. A waiting indicator and Stop replace idle actions; completion is announced without reading each token. On failure keep text available and offer Retry. Offer no Retry for a question that must change first. While a question waits on a lost connection, say Reconnecting… above the composer. Put Stopped or Incomplete reply directly under the text, before its actions. Stop is the main chat's red disc with a square.
- Name an excerpt by its first words. Its popover shows source text, not rendered Markdown. Removal affects only the draft. Nothing reaches the main agent until the person confirms the text with Send, Send now or Queue.
- Keep the transcript anchored only while following the bottom, and reopen it there. Growing text never ends following; only the reader scrolling up does. Anywhere else, keep the text at the top of the view where it is when the width or layout changes, and return to it when the tab opens again.
- Enter follows the main chat: it sends with a keyboard and adds a line on a touch screen. Do not raise the on-screen keyboard over an answer. Provide keyboard alternatives to dragging. Disable the waiting pulse for reduced motion.

## Do's and Don'ts

- Do compare changes to the native Pi transcript and the empty, waiting, table, minimized and reopen states in the supplied reference.
- Don't hardcode a dark theme or add unsupported controls to mimic a screenshot.

## Inkwell integration

Follow `DESIGN.md` in Inkwell's repository (`pi-roam-theme`) for all reading surfaces. Use the live `--th-*` palette with Pi semantic fallbacks. Match main prose and composer line height (desktop 14/22.75, phone 16/24 at default scale), inline code at 0.9em, and independent code preferences. Use a shared 1/1.5/2/3rem gutter for messages and composer. Scope field padding and reset native negative icon margins **only inside the side composer**. The editor sits above the action row. Match the two-line main desktop composer (112px at default size), 32px actions and 10px bottom inset. Phone and floating panes start with a single line. On phones match the main dock: 0.75rem gutter, 36px actions with 44px targets, 1rem bottom inset. Check empty, Vietnamese and multiline at desktop, 125% and phone sizes with Inkwell enabled.

Keep the resting composer edge during focus (`styles/touches.css` in Inkwell), with a visible caret and button keyboard focus. Reserve the accent for enabled Send. In split view, show New beside the title and put a close button on every tab, and group Other side chats, the layout actions and Hide at the right. Share Inkwell’s --ink-chat content cap (46rem fallback) between timeline and composer; measure gutters from pane width, not browser width.
