# Local performance baseline

Run `npm run bench` on an idle machine after `npm ci`. It uses synthetic data and no provider. The command checks results and compares medians against [benchmark.json](benchmark.json); positive deltas mean slower. The JSON records the plugin source revision, runtime, OS, CPU and batch sizes. Use the benchmark script shipped alongside it, not an older script from the recorded plugin revision.

Each case warms up for 10 batches and measures 50. The median and p95 are nearest-rank percentiles of elapsed milliseconds per operation (batch duration divided by batch size), **not** individual event tail latencies. Timings include the harness's async call overhead. Assertions run after each batch.

| Case | One operation |
| --- | --- |
| snapshot-100/500/1000 | Filter an in-memory list with 100 finished answers and varying numbers of ignored entries, redact and assemble roughly 64k characters. No history RPC. |
| redact-1900 | Redact 1,900 synthetic password assignments in prose. |
| request-500 | Build one bounded request from 500 turns and a 64k snapshot. |
| handoff-500 | Select and format recent discussion from 500 turns. |
| select-100-tabs | Select each of 100 tabs once, without React subscribers. |
| stream-100/1000/10000 | Create a store, send once, apply that many cumulative updates and dispose. No DOM, provider or network. |

Compare at least three runs on the same hardware, power settings, Node version and fixture revision. Investigate repeatable slowdowns (e.g. >20% with a meaningful absolute change); do not fail a release on one noisy p95. Only after reviewing changes, run `npm run bench -- --save` with clean, committed plugin sources to replace the baseline. Check the JSON diff before committing. Changing a fixture requires a new baseline.

## Browser rendering

`npm run bench:browser` uses the [synthetic Chromium fixture](testing.md) and compares with [browser-benchmark.json](browser-benchmark.json). Use an idle machine and the same browser, fonts, viewport, power settings and fixture. Run three times and investigate consistent shifts, not a single tail sample. `npm run bench:browser -- --save` explicitly replaces this baseline. Review the diff. The first baseline records HEAD plus `dirty: true`: it includes the new fixture and CSS change, **not** pristine 4907cba. Benchmarks check DOM correctness, not hard timing gates.

Three warmups, then 20 individual samples per row; nearest-rank median and p95 (19th sorted sample). The primary clock starts inside the page at a frame boundary before invoking a store action, dispatching a synthetic textarea input, or emitting provider text. After a microtask, reading `offsetWidth` forces layout. We check the resulting DOM before the next frame. This measures synchronous work through React commit and layout together, not React CPU alone. Frame columns extend the same measurement through the DOM assertion and next animation frame, including scheduling, **not** proof of presentation or physical input latency. `longTasks` counts observed main-thread tasks ≥50 ms overlapping measured intervals; tasks can span work outside the interval. Neither clock includes live Pi, worker, RPC or network latency.

The fixture seeds pairs of short questions and Markdown answers. Reopen mounts an existing history; tab selection goes from blank to loaded with 10 or 30 open tabs. Resize alternates 40% and 50% at frame boundaries, not an uninterrupted pointer trace. Expansion starts split. Stop aborts before output. Stream batches update one visible answer or that answer and three background tabs; separate 8K/32K/64K rows replace a long paragraph with a changing suffix. The 100/1,000/10,000 callback bursts remain in the Node suite, not simulated as thousands of painted frames.

Initial investigation targets: p95 below 100 ms for reopening, expanding and stopping, below 50 ms for input and tab switching, and roughly 16.7 ms per frame at 60 Hz. The 20- and 100-message layout timings meet those latency targets, but reopening 100 messages still produced long tasks. **300 messages is stress**, with a 124.4 ms reopen p95 and 20 long tasks. This is not a guaranteed smooth history size.

| Split resize, messages | Before median / p95 ms | After median / p95 ms |
| --- | ---: | ---: |
| 20 | 5.9 / 8.5 | 4.6 / 6.7 |
| 100 | 20.9 / 23.5 | 11.7 / 13.4 |
| 300 | 54.3 / 62.8 | 28.9 / 33.7 |

Only the host needs `--side-width`. Resetting it on the panel frame stops its propagation into the message tree. Alternating the reset off/on twice at 300 messages (20 resizes each) gave CDP `RecalcStyleDuration` averages of 56.7/28.7 and 52.0/31.2 ms per resize; layout stayed around 5–6 ms. The stress case still misses a frame budget. Profile the real host's transcript as well before considering larger changes.

## Memory lifecycle

`npm run bench:memory` warms up, then repeats two rounds: 100 open/hides, 100 unused tab creations/closures, 50 stopped requests with abort checks, 20 floating/expanded/split cycles, a 500-message history, same-identity restoration and ten short-lived sessions. Samples use fresh CDP sessions, forced GC, JS heap, DOM/listener counts and detached trees. Allow 1.7 seconds for the 1.5-second remount window before comparing sessions. Check retained data and trends, not an arbitrary heap cap.

On the baseline machine, post-grace heap was 8.62 → 8.95 → 9.14 MB (decimal); 81 DOM nodes, 330 listeners and one detached tree with 46 retained nodes at all three points. Direct store close of the long history left 5,296 retained nodes in each round. A synthetic heap inspection traced a path through React's active element to the removed textarea. The direct call bypasses Bridge focus restoration. Reopening and dismissing with Escape returned focus to main and yielded zero detached trees in both rounds, while the used tab remained intentionally available. This is not evidence of unbounded accumulation or proof that all paths are leak-free. Recheck focus and retained nodes on real host remounts; observer/timer cleanup is not individually instrumented. Never attribute whole-Pi heap growth to the plugin. Keep synthetic diagnostic files under ignored `docs/verification/`, never capture credentials or real conversation content.
