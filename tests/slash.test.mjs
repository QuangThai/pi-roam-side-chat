import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { available, listen, lookup } from "../host/slash-bridge.ts";

// Run the real patch additions without mounting an editor or editing any installed files.
const patch = readFileSync(new URL("../patches/pi-roam-1.11.0.patch", import.meta.url), "utf8");
const added = patch
	.split(/\r?\n/)
	.filter((line) => /^\+\t/.test(line))
	.map((line) => line.slice(1))
	.join("\n");
const guard = added.slice(added.indexOf("// Reserve"), added.indexOf("[store, uploads"));
const submit = new Function(
	"parts",
	"message",
	"isUpload",
	"sideEvents",
	"store",
	"actions",
	`${guard}\nreturn 'main';`,
);
const listener = added.slice(added.indexOf("const lookup ="), added.indexOf("}, [handle, sideEvents]"));
const connect = new Function(
	"window",
	"actions",
	"sideEvents",
	"handle",
	`return (${stripTypeScriptTypes(`() => {${listener}}`)})();`,
);

function editor(target = new EventTarget()) {
	const calls = [];
	const actions = { clearHistory: () => calls.push("clear") };
	const events = new EventTarget();
	const disconnect = connect(target, { current: actions }, events, { quote: (value) => calls.push(value) });
	const bridge = lookup(actions, target);
	assert.equal(bridge.events, events);
	const store = { failed: () => calls.push("failed"), sent: () => calls.push("sent") };
	return {
		calls,
		bridge,
		actions,
		disconnect,
		send(parts, upload = false) {
			return submit(parts, parts, () => upload, events, store, { current: actions });
		},
	};
}

test("stock, disconnected and unmatched editors never advertise a command", () => {
	const target = new EventTarget();
	assert.equal(available(lookup({}, target)), false);
	const a = editor(target),
		b = editor(target);
	const stop = listen(a.bridge, () => true);
	assert.equal(available(lookup(a.actions, target)), true);
	assert.equal(available(lookup(b.actions, target)), false);
	a.bridge.quote("quote");
	assert.deepEqual(a.calls, ["quote"]);
	assert.deepEqual(b.calls, []);
	stop();
	assert.equal(available(a.bridge), false);
	a.disconnect();
	assert.equal(lookup(a.actions, target), undefined);
});

test("only acceptance consumes the exact command and clears the draft", () => {
	const e = editor();
	listen(e.bridge, (q) => {
		e.calls.push(q);
		return true;
	});
	for (const command of ["/btw", " /SIDE  first\nsecond  ", "/side\t"]) {
		assert.equal(e.send([command]), undefined);
	}
	assert.deepEqual(e.calls, ["", "clear", "sent", "first\nsecond", "clear", "sent", "", "clear", "sent"]);
});

test("unavailable, rejected, asynchronous, upload and mention cases never forward or clear", () => {
	for (const accept of [undefined, () => false, async () => true]) {
		const e = editor();
		if (accept) listen(e.bridge, accept);
		assert.equal(e.send(["/btw private"]), undefined);
		assert.deepEqual(e.calls, ["failed"]);
	}
	const e = editor();
	listen(e.bridge, () => true);
	assert.equal(e.send(["/side file"], true), undefined);
	assert.equal(e.send(["/btw ", { kind: "mention" }]), undefined);
	assert.deepEqual(e.calls, ["failed", "failed"]);
});

test("normal messages and other commands continue unchanged", () => {
	const e = editor();
	listen(e.bridge, () => true);
	for (const text of ["hello", "see /btw", "/sideways", "/btw/path", "/compact"]) {
		assert.equal(e.send([text]), "main");
	}
	assert.deepEqual(e.calls, []);
});
