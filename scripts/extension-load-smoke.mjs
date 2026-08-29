#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const executable = process.platform === "win32" ? resolve(root, "node_modules", ".bin", "pi.cmd") : resolve(root, "node_modules", ".bin", "pi");
const result = spawnSync(executable, [
	"--offline",
	"--no-session",
	"--no-extensions",
	"--no-skills",
	"--extension", resolve(root, "extensions", "index.ts"),
	"--mode", "rpc",
], { cwd: root, input: "", encoding: "utf8", timeout: 30_000 });
if (result.error) throw result.error;
if (result.status !== 0) {
	process.stderr.write(result.stderr);
	process.stdout.write(result.stdout);
	throw new Error(`Pi extension-load smoke exited ${result.status}`);
}
console.log("Pi extension-load smoke passed without a model call.");
