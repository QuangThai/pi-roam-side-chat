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

## What still needs a browser

In the lab, record Chrome Performance traces while switching tabs, resizing, scrolling and receiving a long reply. Check for tasks over 50 ms and dropped frames. Separate provider latency from time to draw an update. Compare heap snapshots after repeating open/close cycles and leaving the session; allow the remount grace period to expire and collect garbage before comparing. Used tabs retained for reopening are expected. Check detached nodes and retained listeners, not only total heap size. Never publish a trace containing private conversation text or sign-in links.
