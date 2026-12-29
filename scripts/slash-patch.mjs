// Read-only. Verify the exact source before printing the optional patch.
// Run with node scripts/slash-patch.mjs [path-to-pi-roam-package].
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.argv[2] ?? "node_modules/@earendil-works/pi-roam";
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
const chips = readFileSync(resolve(root, "plugins/transcript/chips.tsx"), "utf8");
const chipsHash = createHash("sha256").update(chips.replaceAll("\r\n", "\n")).digest("hex");
const composer = readFileSync(resolve(root, "plugins/transcript/composer.tsx"), "utf8");
const hash = createHash("sha256").update(composer.replaceAll("\r\n", "\n")).digest("hex");
if (
	pkg.name !== "@earendil-works/pi-roam" ||
	pkg.version !== "1.11.0" ||
	chipsHash !== "2cd57797c39429ef381d18e4f445ac6ebb77e3b865a81bb7e461bb5a2b2561a6" ||
	hash !== "3396af75c83b3c18234ad74a16c953610c2a9b2f3df5bf2525c2000f27294d9c"
) {
	throw new Error("Expected unmodified Pi Roam 1.11.0 composer. No patch generated.");
}
process.stdout.write(
	readFileSync(new URL("../patches/pi-roam-1.11.0.patch", import.meta.url), "utf8").replaceAll("\r\n", "\n"),
);
