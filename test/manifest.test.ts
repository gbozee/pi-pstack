import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("Pi manifest exposes extension, skills, and packaged subagent", async () => {
	const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
	assert.deepEqual(pkg.pi.extensions, ["./extensions/index.ts"]);
	assert.deepEqual(pkg.pi.skills, ["./skills"]);
	assert.deepEqual(pkg.pi.subagents.agents, ["./agents"]);
	assert.equal(pkg.peerDependencies["@earendil-works/pi-coding-agent"], "*");
	assert.equal(pkg.peerDependencies["@earendil-works/pi-ai"], "*");
	assert.equal(pkg.peerDependencies["pi-subagents"], ">=0.45.0");
	assert.equal(pkg.peerDependenciesMeta["pi-subagents"].optional, true);
});

test("upstream manifest has unique complete mappings and current target digests", async () => {
	const root = new URL("../", import.meta.url);
	const manifest = JSON.parse(await readFile(new URL("upstream-manifest.json", root), "utf8"));
	assert.equal(new Set(manifest.entries.map((entry: any) => entry.source)).size, manifest.entries.length);
	assert.equal(new Set(manifest.entries.map((entry: any) => entry.target)).size, manifest.entries.length);
	for (const entry of manifest.entries) {
		assert.match(entry.sha256, /^[0-9a-f]{64}$/);
		const digest = createHash("sha256").update(await readFile(new URL(entry.target, root))).digest("hex");
		assert.equal(entry.targetSha256, digest, entry.target);
	}
});
