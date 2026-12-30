# Contributing

Use the [development setup](README.md#development) and [architecture notes](docs/architecture.md). Keep changes focused and include regression tests for fixes. Use fake providers and synthetic conversations. Do not copy a real session into fixtures.

Run `npm run format`, review the diff and run `npm run verify` locally. Follow [the release checklist](docs/testing.md) for integration changes. Include comparable [benchmark results](docs/performance.md) for performance claims. Document user-visible behavior in README and CHANGELOG. Do not regenerate the baseline just to hide a slowdown.
