# Changelog

User-visible changes to Side Chat (`quangthai.side-chat`).

## [0.1.0] - Unreleased

Made for Pi Roam 1.11.0 and 1.12.0. The optional composer patch remains specific to 1.11.0.

### Fixed

- Avoid cutting a surrogate pair at the excerpt preview and streamed response limits.
- Reduce style recalculation when dragging the split divider in long side chats.

### Added

- Ask follow-ups in a panel beside the main conversation. Each question is a separate request to the conversation's
  model, without tools, and adds nothing to the main transcript.
- Open it from **Side chat** in the + menu or with Ctrl+;. On a Pi with the optional patch, also with `/btw` and `/side`.
- Keep several side chats in tabs. Closing a tab that holds a conversation or a draft keeps it in **Other side chats**,
  a button that appears when a chat is closed or its tab is out of view.
- Show the panel split, expanded or floating. It opens again in the layout and at the place you left. Drag it or use the arrow keys to move and resize it.
- Attach excerpts: select text in the main conversation and choose **Ask in side chat**.
- **Hand off** sends a request with the most recent discussion (about 60,000 characters) for the main agent to act on. It shows the text first and sends
  only when confirmed. While the main agent is working,
  **Queue** waits for its run to end and **Send now** reaches it at its next step.
- Stop an answer and ask about the part that arrived. A question stopped before any
  text, or one that failed, returns to the draft. While the connection is lost, the panel says **Reconnecting…**.
- Each tab starts from a snapshot of the main conversation: up to 100 recent messages and 64,000 characters, without
  tool output or reasoning. Values that look like passwords or keys are replaced with `[redacted]`.
- History lives in memory only. A reload or leaving the session can lose it.
