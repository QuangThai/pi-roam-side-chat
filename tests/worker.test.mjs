import assert from "node:assert/strict";
import test from "node:test";
import { BACKGROUND_CONTEXT as ctx, withAbortSignal } from "@earendil-works/pi-roam/v1";
import {
	createModels,
	createRegistry,
	fauxAssistantMessage,
	fauxProvider,
	Harness,
	MemoryStorage,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import worker from "../worker.ts";

test("isolated worker uses authorized models without saving a turn", { timeout: 8000 }, async () => {
	const registry = createRegistry();
	let serve;
	worker.setup(
		{
			serve: (_, factory) => {
				serve = factory;
			},
		},
		{
			contribute: (token, extensions) => {
				assert.equal(token, HarnessPlugins);
				for (const extension of extensions) registry.install(extension);
			},
		},
	);
	const faux = fauxProvider();
	const models = createModels();
	models.setProvider(faux.provider);
	const storage = new MemoryStorage();
	const durable = await Harness.open(storage, { registry, models }, ctx);
	try {
		const conversation = String((await durable.root(ctx)).id);
		const session = "test";
		const model = { provider: faux.models[0].provider, model: faux.models[0].id };
		const registries = new Map([
			[WorkerRuntime, { session }],
			[SessionHarness, { durable, ready: async () => {} }],
			[SessionSettings, { known: true, main: conversation, model, conversations: new Map() }],
		]);
		const updates = [];
		const make = () =>
			serve(
				{ session, conversation },
				{},
				{},
				{
					registry: (token) => ({ value: registries.get(token) }),
					writable: () => ({ set: (text) => updates.push(text) }),
				},
			);
		const request = { messages: [{ role: "user", content: "sample question" }] };
		const person = Object.defineProperty(withAbortSignal(AbortSignal.timeout(5000), ctx), "principal", {
			value: { kind: "person" },
		});
		assert.equal((await make().ask(request, ctx)).status, "unavailable");
		faux.setResponses([fauxAssistantMessage("sample answer")]);
		const rpc = make();
		const result = await rpc.ask(request, person);
		assert.equal((await rpc.ask(request, person)).status, "unavailable");
		model.provider = "not-held";
		assert.equal((await make().ask(request, person)).status, "unavailable");
		assert.deepEqual(result, { status: "done", text: "sample answer" });
		assert.ok(updates.length > 0);
		assert.equal(storage.state.entries.size, 0);
		for (const task of storage.state.tasks.values()) assert.equal(task.input, null);
	} finally {
		await durable.close(ctx);
	}
});

test("worker rejects invalid requests, caps concurrent jobs and releases slots after failure", async () => {
	let serve;
	worker.setup(
		{
			serve: (_, factory) => {
				serve = factory;
			},
		},
		{ contribute: () => {} },
	);
	const gate = Promise.withResolvers();
	const session = "test";
	const harness = { ready: () => gate.promise };
	const make = () =>
		serve(
			{ session, conversation: "main" },
			{},
			{},
			{
				registry: (token) => ({
					value: token === WorkerRuntime ? { session } : token === SessionHarness ? harness : undefined,
				}),
				writable: () => ({ set: assert.fail }),
			},
		);
	const person = Object.defineProperty(withAbortSignal(AbortSignal.timeout(5000), ctx), "principal", {
		value: { kind: "person" },
	});
	const question = { role: "user", content: "sample" };
	const ask = () => make().ask({ messages: [question] }, person);
	for (const messages of [
		[{ role: "assistant", content: "x" }],
		[question, { role: "assistant", content: "x" }],
		[question, { role: "user", content: "x".repeat(128000) }],
	]) {
		assert.equal((await make().ask({ messages }, person)).status, "invalid");
	}
	const running = Array.from({ length: 4 }, ask);
	assert.equal((await ask()).status, "busy");
	gate.reject(new Error("offline"));
	for (const answer of await Promise.all(running)) assert.equal(answer.status, "failed");
	assert.equal((await ask()).status, "failed");
});
