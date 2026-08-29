import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import pstackExtension from "../extensions/index.ts";
import { ALIASES } from "../src/aliases.ts";

function fakeModel(provider: string, id: string, reasoning = true) {
	return { provider, id, name: id, api: "test", baseUrl: "", reasoning, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 1, maxTokens: 1 };
}

test("extension load registers every command and both tools without a model call", async () => {
	const commands = new Map<string, any>();
	const tools = new Map<string, any>();
	const available = [fakeModel("auth", "alpha")];
	const registered = [...available, fakeModel("registered", "no-auth")];
	const pi: any = {
		registerCommand(name: string, definition: unknown) { commands.set(name, definition); },
		registerTool(definition: any) { tools.set(definition.name, definition); },
		getAllTools() { return [...tools.values()].map(({ name }) => ({ name })); },
		getThinkingLevel() { return "medium"; },
		sendUserMessage() { throw new Error("not expected during registration"); },
	};
	pstackExtension(pi);
	assert.deepEqual([...commands.keys()].sort(), [...Object.keys(ALIASES), "pstack-doctor", "setup-pstack"].sort());
	assert.deepEqual([...tools.keys()].sort(), ["pstack_config", "pstack_todo"]);

	const cwd = await mkdtemp(join(tmpdir(), "pi-pstack-extension-"));
	const notifications: string[] = [];
	const ctx: any = {
		cwd,
		model: available[0],
		thinkingLevel: "medium",
		modelRegistry: { getAvailable: () => available, getAll: () => registered },
		ui: { notify(message: string) { notifications.push(message); } },
	};
	await commands.get("pstack-doctor").handler("", ctx);
	assert.match(notifications.at(-1) ?? "", /models: 1 authenticated \/ 2 registered/);
	const configResult = await tools.get("pstack_config").execute("call", {}, undefined, undefined, ctx);
	const details = configResult.details;
	assert.equal(details.routing["how explorer"].model, "auth/alpha");
	assert.ok(["minimal", "low", "medium", "high"].includes(details.routing["how explorer"].thinking));
	assert.doesNotMatch(JSON.stringify(details.routing), /registered\/no-auth/);
	assert.ok(Array.isArray(details.configDiagnostics));

	const todo = tools.get("pstack_todo");
	await todo.execute("add", { action: "add", text: "smoke" }, undefined, undefined, ctx);
	const listed = await todo.execute("list", { action: "list" }, undefined, undefined, ctx);
	assert.match(listed.content[0].text, /smoke/);
});
