import assert from "node:assert/strict";
import test from "node:test";
import { ALIASES, activationMessage } from "../src/aliases.ts";

const expected = ["poteto-mode", "how", "why", "architect", "arena", "interrogate", "reflect", "tdd", "unslop", "automate-me", "figure-it-out", "show-me-your-work", "typescript-best-practices"];

test("friendly aliases map only to namespaced skills", () => {
	assert.deepEqual(Object.keys(ALIASES), expected);
	for (const skill of Object.values(ALIASES)) assert.match(skill, /^pstack-/);
});

test("activation prompt names the exact skill and preserves arguments", () => {
	const message = activationMessage("architect", "design the cache boundary");
	assert.match(message, /`pstack-architect`/);
	assert.match(message, /Read its SKILL\.md/);
	assert.match(message, /User request: design the cache boundary$/);
});

test("packaged content produces a native-style invocation for hidden skills", () => {
	const source = "---\nname: pstack-how\ndescription: test\n---\n\n# How\n\nFollow the flow.";
	const message = activationMessage("how", "explain auth", source, "/pkg/skills/pstack-how/SKILL.md");
	assert.match(message, /^<skill name="pstack-how" location="\/pkg\/skills\/pstack-how\/SKILL\.md">/);
	assert.match(message, /References are relative to \/pkg\/skills\/pstack-how\./);
	assert.doesNotMatch(message, /description: test/);
	assert.match(message, /<\/skill>\n\nexplain auth$/);
});

test("activation prompt does not fabricate an empty request", () => {
	assert.doesNotMatch(activationMessage("how", "  "), /User request:/);
});

test("new friendly aliases retain collision-safe namespaced fallback targets", () => {
	assert.equal(ALIASES["automate-me"], "pstack-automate-me");
	assert.equal(ALIASES["figure-it-out"], "pstack-figure-it-out");
	assert.equal(ALIASES["show-me-your-work"], "pstack-show-me-your-work");
	assert.equal(ALIASES["typescript-best-practices"], "pstack-typescript-best-practices");
});
