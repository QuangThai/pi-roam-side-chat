# Architecture and trust boundaries

## One composer, one store

`web.tsx` keys each bridge by person, session and conversation. `host/bridge.tsx` mounts the panel in that conversation's column. The host owns layout, selection, shortcuts and menu integration. `panel/` renders the store state; it does not call a provider directly.

`conversation/store.ts` owns drafts, excerpts, scroll positions, snapshots and active runs. A tab starts a snapshot read on creation, not on every send. A failed read can be retried. Closing an unused tab aborts its read; closing a used tab **retains** it for reopening. Hiding is not cancellation. `conversation/use-side-store.ts` allows a replacement composer with the same identity to recover state for 1.5 seconds during responsive remounts. It does not transfer live generation requests.

## Side request

1. `conversation/snapshot.ts` filters main entries by type, author and completion. `conversation/redact.ts` masks likely secrets before text clipping. This is best effort and applies to the snapshot, not arbitrary user input.
2. `requestMessages` adds the snapshot and question, keeping recent complete pairs that fit. Excerpts are quoted. An oversized current question is rejected rather than silently shortened.
3. `conversation/client.ts` uses the RPC contract in `contract.ts`. `worker.ts` checks the caller, session, request size, active job count and selected model. A background task with null input runs a live in-memory job. Task metadata and provider usage can persist.
4. `backend/inference.ts` streams text without tools, throttles intermediate progress and limits output. The store checks run identity before applying updates. Stop keeps a partial answer or restores the unanswered draft. Disposing aborts pending work; late updates cannot populate a replacement store.

## Sending to main

`conversation/handoff.ts` formats recent discussion. `panel/hand-off.tsx` previews it and asks for confirmation. `conversation/main-agent.ts` delivers a regular user message, immediately or queued. This is a separate path from side inference: the main agent can take actions with tools, and the message is saved. Review untrusted excerpts before confirming.

For limits and supported versions see [README](../README.md). For panel conventions see [DESIGN](../DESIGN.md).
