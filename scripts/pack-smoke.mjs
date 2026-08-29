#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const destination = await mkdtemp(join(tmpdir(), "pi-pstack-pack-"));
try {
	const output = execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", destination], { encoding: "utf8" });
	const report = JSON.parse(output)[0];
	if (!report || !Array.isArray(report.files)) throw new Error("npm pack did not return a file inventory");
	const archive = join(destination, report.filename);
	const tarEntries = new Set(execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n").map((path) => path.replace(/^package\//, "")));
	const paths = new Set(report.files.map((file) => file.path));
	for (const required of ["package.json", "extensions/index.ts", "agents/pstack-poteto-agent.md", "skills/pstack-poteto-mode/SKILL.md", "LICENSE", "NOTICE", "upstream-manifest.json"]) {
		if (!paths.has(required) || !tarEntries.has(required)) throw new Error(`npm pack omitted ${required}`);
	}
	if (report.files.some((file) => file.path.startsWith("test/") || file.path.startsWith("node_modules/"))) throw new Error("npm pack includes development-only files");
	console.log(`npm pack smoke passed: ${report.files.length} files, ${report.size} bytes, archive extracted inventory verified.`);
} finally {
	await rm(destination, { recursive: true, force: true });
}
