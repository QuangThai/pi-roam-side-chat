import "./runtime.mjs";
import { spawnSync } from "node:child_process";

const suites = {
	logic: ["--test", "tests/*.test.{ts,mjs}"],
	page: [
		"--disable-warning=ExperimentalWarning",
		"--import",
		"@earendil-works/pi-roam/v1/testing/page",
		"--test",
		"--test-timeout=30000",
		"--test-force-exit",
		"tests/*.test.tsx",
	],
};
const mode = process.argv[2];
const coverage =
	mode === "coverage"
		? [
				"--experimental-test-coverage",
				"--test-coverage-include={backend,conversation,host,panel}/**/*.{ts,tsx}",
				"--test-coverage-include=*.{ts,tsx}",
			]
		: [];
for (const suite of mode && mode !== "coverage" ? [mode] : Object.keys(suites)) {
	console.log(`\nSide Chat: ${suite}`);
	const result = spawnSync(process.execPath, [...coverage, ...suites[suite]], { stdio: "inherit" });
	if (result.error) throw result.error;
	if (result.status !== 0) process.exit(result.status ?? 1);
}
