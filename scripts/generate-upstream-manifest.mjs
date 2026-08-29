#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";

const sourceIndex = process.argv.indexOf("--source");
if (sourceIndex < 0 || !process.argv[sourceIndex + 1]) throw new Error("Usage: generate-upstream-manifest.mjs --source /path/to/pstack");
const source = resolve(process.argv[sourceIndex + 1]);
const root = resolve(new URL("..", import.meta.url).pathname);

async function filesUnder(directory) {
	const result = [];
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) result.push(...await filesUnder(path));
		else if (entry.isFile()) result.push(path);
	}
	return result;
}
const digest = async (path) => createHash("sha256").update(await readFile(path)).digest("hex");

await stat(join(source, "skills"));
await stat(join(source, "agents"));
const sourceFiles = [...await filesUnder(join(source, "skills")), ...await filesUnder(join(source, "agents"))].sort();
const entries = [];
const sources = new Set();
const targets = new Set();
for (const path of sourceFiles) {
	const rel = relative(source, path).split(sep).join("/");
	const parts = rel.split("/");
	const target = parts[0] === "skills" ? ["skills", `pstack-${parts[1]}`, ...parts.slice(2)].join("/") : `agents/pstack-${parts.slice(1).join("/")}`;
	if (sources.has(rel)) throw new Error(`Duplicate source mapping: ${rel}`);
	if (targets.has(target)) throw new Error(`Duplicate target mapping: ${target}`);
	sources.add(rel);
	targets.add(target);
	const targetPath = join(root, target);
	await stat(targetPath);
	entries.push({ source: rel, target, sha256: await digest(path), targetSha256: await digest(targetPath) });
}
const manifest = {
	upstream: { project: "poteto/pstack", version: "0.9.0", commit: "74dd2291e8e37b12fd6dc49b2acbd655c6bdaf12" },
	entries,
};
await writeFile(join(root, "upstream-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Recorded ${entries.length} unique upstream mappings with source and target digests.`);
