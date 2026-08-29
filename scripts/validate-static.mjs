#!/usr/bin/env node
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { loadSkillsFromDir } from "@earendil-works/pi-coding-agent";

const root = resolve(new URL("..", import.meta.url).pathname);
const skillRoot = join(root, "skills");
const errors = [];

async function filesUnder(directory) {
	const result = [];
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) result.push(...await filesUnder(path));
		else if (entry.isFile()) result.push(path);
	}
	return result;
}

const skillDirs = (await readdir(skillRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
if (skillDirs.length !== 34) errors.push(`expected 34 skills, found ${skillDirs.length}`);
const piLoaded = loadSkillsFromDir({ dir: skillRoot, source: "pi-pstack-static-validation" });
for (const diagnostic of piLoaded.diagnostics) errors.push(`Pi skill loader: ${diagnostic.message}`);
if (piLoaded.skills.length !== 34) errors.push(`Pi loaded ${piLoaded.skills.length}/34 skills`);
for (const directory of skillDirs) {
	if (!directory.startsWith("pstack-")) errors.push(`skill is not namespaced: ${directory}`);
	const path = join(skillRoot, directory, "SKILL.md");
	let text = "";
	try { text = await readFile(path, "utf8"); } catch { errors.push(`missing ${relative(root, path)}`); continue; }
	const frontmatter = text.match(/^---\n([\s\S]*?)\n---\n/);
	if (!frontmatter) { errors.push(`invalid frontmatter: ${relative(root, path)}`); continue; }
	const name = frontmatter[1].match(/^name:\s*(.+)$/m)?.[1]?.trim();
	if (name !== directory) errors.push(`frontmatter name ${name ?? "missing"} does not match ${directory}`);
	if (!/^description:\s*.+/m.test(frontmatter[1])) errors.push(`missing description: ${relative(root, path)}`);
}

const markdown = (await filesUnder(skillRoot)).filter((path) => path.endsWith(".md"));
const rawInternalNames = skillDirs.map((name) => name.slice("pstack-".length));
const rawNamePattern = rawInternalNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const forbidden = [
	[/\bsubagent_type\b/, "subagent_type"],
	[/\brun_in_background\b/, "run_in_background"],
	[/\bAskQuestion\b/, "AskQuestion"],
	[/`Task`|\bTask tool\b|\bTask call/, "Cursor Task primitive"],
	[/\.cursor\//, ".cursor path"],
	[/\/(?:loop)\b/, "Cursor loop command"],
	[/\bGlob (?:for|to)\b|\bGrep for\b|\bUse Read, Grep\b/, "Cursor-capitalized tool primitive"],
	[/^\s*- `readonly`:\s*`true`/m, "unsupported readonly workflow field"],
];
for (const path of markdown) {
	const text = await readFile(path, "utf8");
	if (!text.trim()) errors.push(`empty Markdown file: ${relative(root, path)}`);
	for (const [pattern, label] of forbidden) if (pattern.test(text)) errors.push(`${label} remains in ${relative(root, path)}`);
	for (const line of text.split(/\r?\n/)) {
		const boldRaw = new RegExp(`\\*\\*(?:${rawNamePattern})\\*\\*(?: principle)? skill`).test(line);
		const codeRawSkill = new RegExp(`\\x60(?:${rawNamePattern})\\x60 skill`).test(line);
		const operationalRaw = /(?:run|route|invoke|delegate|fans out|prescribes|shaped)\b/i.test(line) && new RegExp(`\\x60(?:${rawNamePattern})\\x60`).test(line);
		if (boldRaw || codeRawSkill || operationalRaw) errors.push(`unnamespaced internal skill reference in ${relative(root, path)}: ${line.trim()}`);
	}
	for (const match of text.matchAll(/\[[^\]]*\]\((\.\.?\/[^)]+)\)/g)) {
		const raw = match[1].split("#")[0].split("?")[0];
		try { await stat(resolve(dirname(path), decodeURIComponent(raw))); } catch { errors.push(`broken reference ${match[1]} in ${relative(root, path)}`); }
	}
}

const agent = await readFile(join(root, "agents", "pstack-poteto-agent.md"), "utf8");
if (!/^name:\s*pstack-poteto-agent$/m.test(agent) || !/^skills:\s*pstack-poteto-mode$/m.test(agent)) errors.push("packaged poteto agent metadata is invalid");
if (/^thinking:/m.test(agent)) errors.push("packaged poteto agent must not override configured role thinking");
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
if (!pkg.pi?.extensions?.includes("./extensions/index.ts")) errors.push("extension missing from Pi manifest");
if (!pkg.pi?.subagents?.agents?.includes("./agents")) errors.push("pi.subagents.agents missing from manifest");
if (pkg.peerDependencies?.["pi-subagents"] !== ">=0.45.0" || !pkg.peerDependenciesMeta?.["pi-subagents"]?.optional) errors.push("pi-subagents must remain an optional >=0.45.0 peer");
if (errors.length) {
	console.error(errors.map((error) => `- ${error}`).join("\n"));
	process.exit(1);
}
console.log(`Static validation passed: ${skillDirs.length} skills and ${markdown.length} Markdown files checked.`);
