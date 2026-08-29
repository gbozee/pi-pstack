import assert from "node:assert/strict";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ROLE_SPECS, configForModel, modelKey, readConfig, readConfigDocument, resolveConfig, validateConfig, writeConfig } from "../src/config.ts";

const models = [
	{ provider: "test", id: "alpha", name: "Alpha", supportedThinking: ["low", "high"] as const },
	{ provider: "other", id: "beta", name: "Beta", supportedThinking: ["off"] as const },
];
const route = (model: string, thinking: "off" | "low" | "high" = "high") => ({ model, thinking });

test("model IDs and thinking use exact authenticated registry identity", () => {
	assert.equal(modelKey(models[0]), "test/alpha");
	assert.deepEqual(validateConfig({ version: 1, roles: { "how explorer": route("alpha") } }, models), ["how explorer references unavailable model: alpha"]);
	assert.deepEqual(validateConfig({ version: 1, roles: { "how explorer": route("test/alpha", "low") } }, models), []);
	assert.deepEqual(validateConfig({ version: 1, roles: { "how explorer": route("test/alpha", "off") } }, models), ["how explorer references unsupported thinking for test/alpha: off"]);
});

test("automatic config covers every role, preserves panel shape, and keeps supported effective thinking", () => {
	const config = configForModel(models[0], "low");
	assert.deepEqual(Object.keys(config.roles).sort(), Object.keys(ROLE_SPECS).sort());
	assert.deepEqual(config.roles["how explorer"], route("test/alpha", "low"));
	assert.deepEqual(config.roles["how critics"], [route("test/alpha", "low")]);
	assert.deepEqual(validateConfig(config, models), []);
	assert.deepEqual(configForModel(models[1], "high").roles["how explorer"], route("other/beta", "off"));
});

test("resolved routing rejects unauthenticated registered IDs and uses only authenticated fallback", () => {
	const config = { version: 1 as const, roles: { "how explorer": route("registered/no-auth"), "arena runners": [route("other/beta", "off"), route("gone/model")] } };
	const resolved = resolveConfig(config, models, models[0], "low");
	assert.deepEqual(resolved.routing["how explorer"], route("test/alpha", "low"));
	assert.deepEqual(resolved.routing["arena runners"], [route("other/beta", "off")]);
	assert.deepEqual(resolved.invalid, ["how explorer: registered/no-auth", "arena runners: gone/model"]);
	const noAuthenticated = resolveConfig(config, [], { provider: "registered", id: "no-auth" });
	assert.equal(noAuthenticated.routing["how explorer"], undefined);
});

test("validated config is written atomically with private permissions", async () => {
	const directory = await mkdtemp(join(tmpdir(), "pi-pstack-"));
	const path = join(directory, "nested", "pstack.json");
	const config = configForModel(models[1]);
	await writeConfig(config, models, path);
	assert.deepEqual(await readConfig(path), config);
	assert.equal((await stat(path)).mode & 0o777, 0o600);
	assert.match(await readFile(path, "utf8"), /other\/beta/);
	await assert.rejects(() => writeConfig({ version: 1, roles: { "how explorer": route("missing/id") } }, models, path), /unavailable model/);
	assert.deepEqual(await readConfig(path), config);
});

test("malformed configuration keeps a diagnostic", async () => {
	const directory = await mkdtemp(join(tmpdir(), "pi-pstack-bad-"));
	const path = join(directory, "pstack.json");
	await writeFile(path, "{ nope", "utf8");
	const document = await readConfigDocument(path);
	assert.equal(document.config, undefined);
	assert.match(document.error ?? "", /malformed JSON/);
});
