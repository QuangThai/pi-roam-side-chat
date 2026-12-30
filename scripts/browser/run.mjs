import "../runtime.mjs";
import { resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const mode = process.argv[2];
const bundle = await build({
	entryPoints: ["scripts/browser/fixture.jsx"],
	bundle: true,
	write: false,
	outdir: "dist",
	jsx: "automatic",
	define: { "process.env.NODE_ENV": '"production"' },
	plugins: [
		{
			name: "lab-boundaries",
			setup(api) {
				api.onResolve(
					{
						filter:
							/^(?:@earendil-works\/pi-roam\/v1\/web.*|.*\/(?:main-agent|snapshot|client|menu|slash)\.tsx?)$/,
					},
					(args) => {
						if (!args.importer.includes("node_modules")) return { path: resolve("scripts/browser/boundary.jsx") };
					},
				);
				api.onResolve({ filter: /use-side-store\.ts$/ }, ({ importer }) => {
					if (importer.endsWith("bridge.tsx")) return { path: resolve("scripts/browser/boundary.jsx") };
				});
			},
		},
	],
});
const asset = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext)).text;
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Side Chat fixture</title><style>${asset(".css")}
*{box-sizing:border-box}body{margin:0;font:16px system-ui;background:var(--semantic-color-background-canvas);color:var(--semantic-color-text-primary)}#column{height:100vh;display:flex;flex-direction:column}[data-transcript]{flex:1;padding:48px}</style><div id="root"></div><script src="/fixture.js"></script></html>`;
const browser = await chromium.launch({ channel: process.env.SIDE_CHAT_BROWSER || "chrome" });
// Bound even an in-page benchmark that stops yielding animation frames.
const watchdog = setTimeout(() => {
	console.error("Browser suite exceeded 3 minutes");
	process.exitCode = 1;
	void browser.close();
}, 180000);
try {
	const errors = [];
	const page = await browser.newPage({
		viewport: { width: 1366, height: 768 },
		reducedMotion: "reduce",
		serviceWorkers: "block",
	});
	page.setDefaultTimeout(5000);
	page.on("pageerror", (err) => {
		console.error(err.message);
		errors.push(err);
	});
	await page.route("**/*", (route) => {
		const url = route.request().url();
		if (url === "https://fixture.invalid/") return route.fulfill({ contentType: "text/html", body: html });
		if (url === "https://fixture.invalid/fixture.js")
			return route.fulfill({ contentType: "application/javascript", body: asset(".js") });
		return route.abort();
	});
	await page.goto("https://fixture.invalid/");
	await page.waitForFunction(() => window.fx?.store);
	for (const name of mode === "all" ? ["flows", "visual", "a11y"] : [mode]) {
		if (!["flows", "visual", "a11y", "profile", "memory"].includes(name)) throw Error("Unknown browser suite");
		const suite = await import(`./${name === "a11y" ? "visual" : name}.mjs`);
		await suite[name](page);
		if (errors.length) throw new AggregateError(errors, "Browser errors");
		console.log("PASS", name);
	}
} finally {
	clearTimeout(watchdog);
	await browser.close();
}
