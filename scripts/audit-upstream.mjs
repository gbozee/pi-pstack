#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const manifest = JSON.parse(await readFile(join(root, "upstream-manifest.json"), "utf8"));
if (manifest.upstream.version !== "0.9.0" || manifest.upstream.commit !== "74dd2291e8e37b12fd6dc49b2acbd655c6bdaf12") throw new Error("Unexpected upstream provenance");
if (!Array.isArray(manifest.entries) || manifest.entries.length === 0) throw new Error("Upstream manifest is empty");

const digest = async (path) => createHash("sha256").update(await readFile(path)).digest("hex");
async function filesUnder(directory) {
	const result = [];
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) result.push(...await filesUnder(path));
		else if (entry.isFile()) result.push(path);
	}
	return result;
}

const sources = new Set();
const targets = new Set();
for (const entry of manifest.entries) {
	if (sources.has(entry.source)) throw new Error(`Duplicate mapped source: ${entry.source}`);
	if (targets.has(entry.target)) throw new Error(`Duplicate mapped target: ${entry.target}`);
	sources.add(entry.source);
	targets.add(entry.target);
	const target = join(root, entry.target);
	await stat(target);
	if (!entry.targetSha256) throw new Error(`Missing target digest: ${entry.target}`);
	if (await digest(target) !== entry.targetSha256) throw new Error(`Packaged target digest differs: ${entry.target}`);
}

const sourceIndex = process.argv.indexOf("--source");
if (sourceIndex >= 0) {
	const source = process.argv[sourceIndex + 1];
	if (!source) throw new Error("--source requires a path");
	const sourceRoot = resolve(source);
	const actualSources = [...await filesUnder(join(sourceRoot, "agents")), ...await filesUnder(join(sourceRoot, "skills"))]
		.map((path) => relative(sourceRoot, path).split(sep).join("/")).sort();
	const missing = actualSources.filter((path) => !sources.has(path));
	const extra = [...sources].filter((path) => !actualSources.includes(path)).sort();
	if (missing.length || extra.length) throw new Error(`Upstream tree coverage differs; missing manifest entries: ${missing.join(", ") || "none"}; extra manifest entries: ${extra.join(", ") || "none"}`);
	for (const entry of manifest.entries) {
		if (await digest(join(sourceRoot, entry.source)) !== entry.sha256) throw new Error(`Upstream source digest differs: ${entry.source}`);
	}
}
console.log(`Upstream audit passed: ${manifest.entries.length} unique source/target mappings with target drift checks from pstack ${manifest.upstream.version}.`);
