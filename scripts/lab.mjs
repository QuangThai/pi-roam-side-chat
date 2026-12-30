// Disposable copy only: never patch the installation or use the default Pi.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const release = ".lab/release";
const pi = resolve(".lab/pi");
const plugin = resolve(pi, "plugins/quangthai-side-chat");
/** The folders the plugin is made of: a new one goes here too. */
const folders = ["backend", "conversation", "host", "panel"];
const verb = process.argv[2] ?? "prepare";
if (!["prepare", "start", "stop", "status", "apply"].includes(verb))
	throw new Error("Expected prepare, start, stop, status or apply");
if (!existsSync(release)) {
	if (!["prepare", "start"].includes(verb)) throw new Error("No side-chat lab here yet");
	const patch = execFileSync(process.execPath, ["scripts/slash-patch.mjs"]);
	cpSync("node_modules/@earendil-works/pi-roam", release, { recursive: true });
	execFileSync("git", ["apply", `--directory=${release}`, "-"], { input: patch });
}
if (["prepare", "start", "apply"].includes(verb)) {
	// Only what is copied now: a file moved or deleted here must not stay behind in the lab.
	rmSync(plugin, { recursive: true, force: true });
	mkdirSync(plugin, { recursive: true });
	for (const file of readdirSync(".")) {
		if (/\.(tsx?|md)$/.test(file) || ["plugin.json", "package.json", "LICENSE", ...folders].includes(file))
			cpSync(file, resolve(plugin, file), { recursive: true });
	}
	// Copy only published topics, never local references or verification artifacts.
	mkdirSync(resolve(plugin, "docs"), { recursive: true });
	for (const name of ["architecture.md", "testing.md", "performance.md", "benchmark.json", "browser-benchmark.json"])
		cpSync(resolve("docs", name), resolve(plugin, "docs", name));
}
if (verb === "prepare") console.log("Prepared .lab. No running Pi was changed.");
else
	execFileSync(
		process.execPath,
		[`${release}/dist/pi-roam.js`, verb, "--dir", pi, ...(verb === "start" ? ["--port", "18465"] : [])],
		{ stdio: "inherit" },
	);
