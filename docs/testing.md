# Testing and release

## Local checks

After `npm ci`, run `npm run verify`. It stops on a failed check or test. TypeScript checks plugin sources, not the tests. `npm run test:logic` runs Node tests including the worker harness with a fake provider. `npm run test:page` loads Pi's page stand-ins in jsdom. Keep the two environments separate. Neither proves browser layout or provider performance.

`npm run test:coverage` reruns both suites with Node's experimental V8 coverage. Read the line, branch and function columns **per suite**. Only loaded plugin files matching the include patterns are reported. Do not average these reports or treat them as whole-repository coverage. Inspect uncovered paths and add behavior tests before setting thresholds.

Keep the development dependency on Pi Roam 1.11.0: the jsdom tests use `/v1/testing/page`, which 1.12.0 no longer exports. The runtime peer range also accepts 1.12.0. Validate that host separately with its plugin checker, TypeScript, logic tests and browser flows. For visual comparisons use the same host dependencies on both sides; Markdown rendering can differ across Pi versions.

## Browser verification without a lab

Run `npm run verify:browser` after `npm ci` with an installed Chrome (or set `SIDE_CHAT_BROWSER=msedge` for Edge). The runner launches a fresh, headless Chromium profile, fails on page exceptions, assertion failures or a three-minute timeout, and closes its own browser. No server, account, model or saved profile is needed. Browser launch errors usually mean the requested channel isn't installed. Run individual suites to isolate failures:

- `npm run test:browser`: 28 interaction and recovery scenarios, including real pointer capture, keyboard focus, scroll anchoring, column changes, tab isolation, IME key events, touch emulation, interrupted streams and hand-off confirmation. Each starts on a fresh document.
- `npm run test:visual`: 16 scenes at 360×800, 390×844, 768×1024, 1366×768 and 1920×1080, including a fixed viewport with 739/740/741 px columns. Checks layout, composer/header bounds and horizontal overflow, then compares exact PNG hashes against `scripts/browser/visual.json`. Both color schemes are represented, not every combination. Only hashes are tracked. Review the actual synthetic PNGs in ignored `docs/verification/` **before** `npm run test:visual -- --save`; then rerun without `--save`. Keep a local copy of reviewed images before comparing a change. Animation and transitions are disabled, caret hidden, fonts and frames awaited. Browser version, OS fonts and rasterization affect hashes: use the [reference environment](browser-benchmark.json), not a different browser to bless a mismatch.
- `npm run test:a11y`: axe-core scans those scenes for WCAG A/AA tags through 2.2 within the panel and open dialog/menu portals. Critical and serious findings fail; review lower severities too. This is not a conformance test. Inspect focus order, announced state changes, actual target spacing and themes manually.

**Boundary:** Pi Roam 1.11.0's published `/v1/testing/page` supplies jsdom, not browser layout. `scripts/browser/run.mjs` uses the installed esbuild to bundle production React, Elanor, Markdown, Pi design tokens, real plugin CSS modules, Bridge, hooks, store and panel in memory. Playwright fulfills the fixture document and script locally and aborts other routed requests. `fixture.jsx` supplies a synthetic column and transcript. `boundary.jsx` substitutes Pi registry, popup adapter, icons, snapshot, provider/RPC and main-agent delivery, exposes the committed store, and disables host menu and slash registration. Pending requests can emit cumulative text, fail, finish or deliver stale callbacks. A simulated timeout or connection label tests recovery, not a transport deadline. No claim about real session authorization, installed themes, model speed or the Pi shell follows from this fixture. Keep the worker and page suites as separate evidence.

## Real lab integration

1. Start the isolated lab with `npm run lab -- start`. Use `npm run lab -- apply` if it was already running and sources changed. Never paste the sign-in URL into a script or issue.
2. Run `npm run test:e2e` with Chrome installed. For Edge set `SIDE_CHAT_BROWSER=msedge`. Playwright Core uses the installed browser, not a downloaded browser bundle.
3. In the new temporary browser window, sign in to the **lab** using its personal link in the same tab. Within two minutes open a single session with a main conversation, no other panes and at least 740 px available for its column. Let the script take over once the composer appears.
4. It exercises Ctrl+;, keyboard resize, split/expanded/floating layouts, new tab, Delete, Escape and draft recovery across phone/desktop viewport changes. With `npm run test:e2e -- --menu`, also choose **+ → Side chat** when prompted; the script checks the reopened draft. Use only a synthetic session. It never presses Send. The window closes on success or failure. Stop the lab with `npm run lab -- stop` when finished.

If connection is refused, check `npm run lab -- status` and port 18465. A missing launcher usually means the plugin is not loaded or the session has no main conversation. For runtime errors such as `EISDIR` on older Windows Node builds, check `node -v` and the [development setup](../README.md#development) first.

## Before releasing or changing Pi versions

- Run `npm ci`, `npm run verify`, coverage, [benchmarks](performance.md) and the browser smoke test. Record Node, OS, Pi and browser versions with results.
- Check keyboard-only navigation and visible focus from the main composer through tabs, resize handle and hand-off dialog. With a screen reader, verify selected tabs, Answering/Reconnecting/Stopped, errors, completion and focus return. Check 125%, 150% and 200% browser zoom, narrow view, light/dark host contrast, touch targets, real phone keyboard, Vietnamese IME, multiline paste, overflow tabs, pointer resize, selection and scroll preservation. Switch between two synthetic sessions and check their drafts never mix. jsdom does not establish accessibility conformance.
- With synthetic text and an approved lab provider, check streaming, Stop, retry, disconnect, reconnect, session changes and hand-off confirmation for both Queue and Send now. These actions can incur costs and send ordinary messages to main.
- Check the unpatched menu and shortcut separately. Revalidate the patch against the exact Pi sources before enabling `/btw` or `/side`. Do not bypass hash mismatches. Rebuild the disposable lab release after patch changes.
- Keep `package.json`, `plugin.json`, lockfile, README and changelog consistent. Review local changes and exclude `.lab/`, credentials and private traces. Keep the previous known-good revision for rollback; disable the plugin and reinstall that revision if needed.
