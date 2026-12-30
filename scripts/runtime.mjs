import { readFileSync } from "node:fs";

const minimum = readFileSync(new URL("../.node-version", import.meta.url), "utf8").trim();
const actual = process.versions.node.split(".").map(Number);
for (const [i, part] of minimum.split(".").entries()) {
	if (actual[i] > Number(part)) break;
	if (actual[i] < Number(part)) {
		console.error(
			`Side Chat needs Node >=${minimum}; found ${process.version} (${process.execPath}). Switch Node on PATH before running npm. See README.md → Development.`,
		);
		process.exit(1);
	}
}
