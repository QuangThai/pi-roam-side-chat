# Side Chat

A side chat for [Pi Roam](https://www.npmjs.com/package/@earendil-works/pi-roam) **1.11.0 or 1.12.0** (`quangthai.side-chat`). Ask follow-up questions in a panel beside the main conversation without adding them to it, then hand the result to the main agent when you are ready.

Each question is a separate request to the conversation's model and may cost money. The side chat has no tools.

## Features

- **Side questions:** ask in a split, full-width or floating panel, with several chats in tabs.
- **Excerpts:** select text in the main conversation and choose **Ask in side chat**.
- **Hand off:** give the main agent a request together with the side chat as context.
- **Queue:** while the main agent is working, wait for its run to finish or send the message now.

## Install

As owner of a Pi Roam **1.11.0 or 1.12.0** installation, review the source, then use **Add plugin** on the Plugins page with the repository URL, or run:

```sh
pi-roam plugin install https://github.com/QuangThai/pi-roam-side-chat.git
```

Follow Pi's prompts to load the plugin. Open a session with a main conversation and a model. The optional composer patch is **not** needed for the menu or keyboard shortcut.

## Usage

### Open and ask

- Press **Ctrl+;** or choose **Side chat** in the **+** menu.
- On a Pi with the [optional patch](#optional-btw-and-side-commands), type `/btw question` or `/side question`. The command alone opens the panel. If the current tab is busy or holds a draft, the question opens in a new tab.
- **Enter** sends and **Shift+Enter** adds a line. On a touch screen, **Enter** adds a line and the button sends, as in the main chat.
- **Stop** ends only the side answer. The text that arrived stays, and follow-up questions can refer to it. If nothing arrived, your question returns to the composer.

### Send work to the main agent

- **Hand off** in the side composer sends a request with the side chat's discussion. An unsent draft becomes the request.
- It shows the text first, lets you edit the request, and sends only after you confirm.
- While the main agent is working, **Queue** delivers the message after the current run ends. **Send now** delivers it at the agent's next step.

### Arrange the panel

- Use the header buttons to switch between split, full-width and floating views. A narrow window has no split view.
- Drag the divider, or focus it and use the arrow keys, to resize the panel.
- Close a tab with its ✕, or with Delete while the tab has focus.
- Closing a tab that holds a conversation or a draft keeps it. Reopen it from **Other side chats**, or press **Ctrl+;** after closing the last tab.

## Optional `/btw` and `/side` commands

The optional patch is for **1.11.0 only**. Do not apply it to 1.12.0. Pi Roam 1.11.0 has no public hook that can hold back a command before it is submitted. `patches/pi-roam-1.11.0.patch` adds one to Pi's composer.

> [!WARNING]
> Use `/btw` and `/side` only when Pi suggests them as you type. Without the patch, Pi sends them to the main agent as ordinary messages.

The lab below checks Pi's version and file hashes, then patches its own copy. It never changes your installed Pi. Check the patch again whenever you upgrade Pi.

## Privacy and limits

- **Context:** each tab takes a snapshot of the main conversation when it is created: at most 100 recent messages and 64,000 characters, found within the latest 1,000 entries. It holds your own messages and finished answers, without tool output, reasoning or expanded files. Open a new tab for fresh context.
- **Redaction:** in the main snapshot, values that look like passwords or keys are replaced with `[redacted]`. This cannot catch every secret. Review your questions, selected excerpts and hand-off yourself; they do not go through snapshot redaction.
- **Provider:** every question sends the snapshot and a bounded part of the side chat to the model provider, whose retention policy applies.
- **Requests:** at most 128,000 characters and 64 messages in, 8,192 tokens out (fewer if the model allows fewer), 180 seconds, and four concurrent questions per worker.
- **Storage:** side chats live in memory. Reloading the page or leaving the session can lose them. Pi stores task metadata and usage, but not the text of side questions or answers.
- **Messages to main:** these are ordinary messages from you. They are saved in the session, and the main agent may use its tools to act on them. A hand-off budgets about 60,000 characters for discussion, prioritizing recent turns and showing them in chronological order. Pending excerpts, separators and the request can make the final message longer.
- **Not supported:** files, images, voice input and slash commands inside the panel. The plugin targets Pi Roam 1.11.0 and 1.12.0.

## Development

You need Git and Node.js 26.15.1 or later. Use the version in `.node-version` to reproduce the local checks. Run `node -v` first. On Windows, check `where.exe node` if the shell uses an older installation. For a Pi runtime in a sibling folder, this PowerShell command selects it for the current shell only:

```powershell
$env:Path = "$(Resolve-Path ..\pi-roam\runtime);$env:Path"
node -v
```

```sh
npm ci
npm run verify         # npm run check (TypeScript, Biome, plugin validation) + npm test
npm run test:coverage  # Separate logic and jsdom reports
npm run bench          # Compare with the checked-in baseline
npm run verify:browser # Synthetic Chrome flows, screenshot comparison and axe
npm run bench:browser  # React + DOM/layout timings and frame intervals
npm run bench:memory   # Chromium lifecycle and forced-GC samples
npm run test:e2e       # Optional: running lab, Chrome and interactive sign-in required
npm run format         # Apply Biome's fixes
```

`plugin check` prints one expected warning about the hyphen in `side-chat`.

All checks run locally. See [Testing and release](docs/testing.md), [Performance](docs/performance.md) and [Architecture](docs/architecture.md). No browser, live provider or lab is required for `verify`.

### Run the lab

The lab is a separate, patched Pi in `.lab/`, on port 18465. It does not use your default Pi's settings, accounts or models.

```sh
npm run lab -- start
npm run lab -- apply    # Copy your changes into the running lab
npm run lab -- stop
```

On Windows, keep the checkout under your user profile or restrict access to `.lab/` before starting: it can contain local keys. `start` prints a personal sign-in link; do not share it. Set up a model provider in the lab and start a main conversation before you open a side chat. After changing the patch, stop the lab and delete `.lab/release` so that it is rebuilt.

### Project structure

```text
plugin.json  plugin.ts          plugin manifest and identity
server.ts  web.tsx  worker.ts   entry points loaded by Pi
contract.ts                     protocol between the page and the worker
panel/                          panel, tabs, messages, composer and confirmations
conversation/                   tab state, context, redaction and main-agent delivery
host/                           integration with Pi's layout, menu, shortcut and commands
backend/                        model requests
patches/                        optional composer patch
scripts/                        local checks, benchmarks and lab helpers
tests/                          automated tests
```

Pi finds the entry points, `plugin.ts` and `plugin.json` only in the root folder. When you add a source folder or publish a new documentation topic, also add it to `scripts/lab.mjs`. Keep each component's CSS beside it, and keep rules for the same element in one file, because the order between files is not guaranteed.

See [DESIGN.md](DESIGN.md) for the interface and [CHANGELOG.md](CHANGELOG.md) for changes.

## License

[MIT](LICENSE)
