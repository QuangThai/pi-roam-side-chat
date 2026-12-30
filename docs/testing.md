# Testing and release

## Local checks

After `npm ci`, run `npm run verify`. It stops on a failed check or test. TypeScript checks plugin sources, not the tests. `npm run test:logic` runs Node tests including the worker harness with a fake provider. `npm run test:page` loads Pi's page stand-ins in jsdom. Keep the two environments separate. Neither proves browser layout or provider performance.

`npm run test:coverage` reruns both suites with Node's experimental V8 coverage. Read the line, branch and function columns **per suite**. Only loaded plugin files matching the include patterns are reported. Do not average these reports or treat them as whole-repository coverage. Inspect uncovered paths and add behavior tests before setting thresholds.

## Browser smoke test

1. Start the isolated lab with `npm run lab -- start`. Use `npm run lab -- apply` if it was already running and sources changed. Never paste the sign-in URL into a script or issue.
2. Run `npm run test:e2e` with Chrome installed. For Edge set `SIDE_CHAT_BROWSER=msedge`. Playwright Core uses the installed browser, not a downloaded browser bundle.
3. In the new temporary browser window, sign in to the **lab** using its personal link in the same tab. Within two minutes open a single session with a main conversation, no other panes and at least 740 px available for its column. Let the script take over once the composer appears.
4. It exercises Ctrl+;, keyboard resize, split/expanded/floating layouts, new tab, Delete, Escape and draft recovery. It never presses Send. The window closes on success or failure. Stop the lab with `npm run lab -- stop` when finished.

If connection is refused, check `npm run lab -- status` and port 18465. A missing launcher usually means the plugin is not loaded or the session has no main conversation. For runtime errors such as `EISDIR` on older Windows Node builds, check `node -v` and the [development setup](../README.md#development) first.

## Before releasing or changing Pi versions

- Run `npm ci`, `npm run verify`, coverage, [benchmarks](performance.md) and the browser smoke test. Record Node, OS, Pi and browser versions with results.
- Check keyboard-only navigation, screen reader names/focus, 200% zoom, narrow view, light/dark contrast, overflow tabs, pointer resize, selection and scroll preservation. jsdom does not establish accessibility conformance.
- With synthetic text and an approved lab provider, check streaming, Stop, retry, disconnect, reconnect, session changes and hand-off confirmation for both Queue and Send now. These actions can incur costs and send ordinary messages to main.
- Check the unpatched menu and shortcut separately. Revalidate the patch against the exact Pi sources before enabling `/btw` or `/side`. Do not bypass hash mismatches. Rebuild the disposable lab release after patch changes.
- Keep `package.json`, `plugin.json`, lockfile, README and changelog consistent. Review local changes and exclude `.lab/`, credentials and private traces. Keep the previous known-good revision for rollback; disable the plugin and reinstall that revision if needed.
