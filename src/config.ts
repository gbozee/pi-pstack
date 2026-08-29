import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import type { ModelThinkingLevel } from "@earendil-works/pi-ai";

export const ROLE_SPECS = {
	"feature, refactoring": "single",
	"bug-fix, perf-issue": "single",
	"judgment and prose": "single",
	"how explorer": "single",
	"how explainer": "single",
	"how critics": "panel",
	"why investigators": "single",
	"why synthesizer": "single",
	"reflect tooling": "single",
	"reflect judgment, divergent, synthesizer": "single",
	"arena runners": "panel",
	"architect runners": "panel",
	"interrogate reviewers": "panel",
} as const;

export type Role = keyof typeof ROLE_SPECS;
export type ModelRoute = { model: string; thinking: ModelThinkingLevel };
export type PstackConfig = { version: 1; roles: Partial<Record<Role, ModelRoute | ModelRoute[]>> };
export type RegistryModel = { provider: string; id: string; name?: string; supportedThinking?: readonly ModelThinkingLevel[] };

export const CONFIG_PATH = join(homedir(), ".pi", "agent", "pstack.json");
const DEFAULT_THINKING: readonly ModelThinkingLevel[] = ["minimal", "low", "medium", "high"];

export function modelKey(model: RegistryModel): string {
	return `${model.provider}/${model.id}`;
}

export function supportedThinking(model: RegistryModel): readonly ModelThinkingLevel[] {
	return model.supportedThinking?.length ? model.supportedThinking : DEFAULT_THINKING;
}

export function selectThinking(model: RegistryModel, preferred?: ModelThinkingLevel): ModelThinkingLevel {
	const supported = supportedThinking(model);
	if (preferred && supported.includes(preferred)) return preferred;
	return supported.includes("high") ? "high" : supported[0] ?? "off";
}

export function validateModelId(id: string, models: readonly RegistryModel[]): boolean {
	return models.some((model) => modelKey(model) === id);
}

function isRoute(value: unknown): value is ModelRoute {
	return !!value && typeof value === "object" && !Array.isArray(value)
		&& typeof (value as Record<string, unknown>).model === "string"
		&& typeof (value as Record<string, unknown>).thinking === "string";
}

export function validateConfig(config: unknown, models: readonly RegistryModel[]): string[] {
	const errors: string[] = [];
	if (!config || typeof config !== "object" || Array.isArray(config)) return ["configuration must be an object"];
	const value = config as Record<string, unknown>;
	if (value.version !== 1) errors.push("version must be 1");
	if (!value.roles || typeof value.roles !== "object" || Array.isArray(value.roles)) return [...errors, "roles must be an object"];
	for (const [role, route] of Object.entries(value.roles as Record<string, unknown>)) {
		if (!(role in ROLE_SPECS)) {
			errors.push(`unknown role: ${role}`);
			continue;
		}
		const values = isRoute(route) ? [route] : Array.isArray(route) ? route : [];
		if (values.length === 0 || values.some((item) => !isRoute(item))) {
			errors.push(`${role} must contain at least one { model, thinking } route`);
			continue;
		}
		if (ROLE_SPECS[role as Role] === "single" && values.length !== 1) errors.push(`${role} accepts one route`);
		for (const item of values as ModelRoute[]) {
			const model = models.find((candidate) => modelKey(candidate) === item.model);
			if (!model) errors.push(`${role} references unavailable model: ${item.model}`);
			else if (!supportedThinking(model).includes(item.thinking)) errors.push(`${role} references unsupported thinking for ${item.model}: ${item.thinking}`);
		}
	}
	return errors;
}

export type ConfigDocument = { config?: PstackConfig; error?: string };

export async function readConfigDocument(path = CONFIG_PATH): Promise<ConfigDocument> {
	let source: string;
	try {
		source = await readFile(path, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
		return { error: `configuration is unreadable: ${(error as Error).message}` };
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(source);
	} catch (error) {
		return { error: `configuration contains malformed JSON: ${(error as Error).message}` };
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { error: "configuration must be an object" };
	const value = parsed as Record<string, unknown>;
	if (value.version !== 1 || !value.roles || typeof value.roles !== "object" || Array.isArray(value.roles)) {
		return { config: parsed as PstackConfig, error: "configuration has an invalid top-level shape" };
	}
	return { config: parsed as PstackConfig };
}

export async function readConfig(path = CONFIG_PATH): Promise<PstackConfig | undefined> {
	return (await readConfigDocument(path)).config;
}

export async function writeConfig(config: PstackConfig, models: readonly RegistryModel[], path = CONFIG_PATH): Promise<void> {
	const errors = validateConfig(config, models);
	if (errors.length > 0) throw new Error(errors.join("; "));
	await mkdir(dirname(path), { recursive: true, mode: 0o700 });
	const temporary = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
	await writeFile(temporary, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
	await rename(temporary, path);
}

export function configForModel(model: RegistryModel, preferred?: ModelThinkingLevel): PstackConfig {
	const route: ModelRoute = { model: modelKey(model), thinking: selectThinking(model, preferred) };
	const roles: PstackConfig["roles"] = {};
	for (const [role, kind] of Object.entries(ROLE_SPECS) as [Role, (typeof ROLE_SPECS)[Role]][]) {
		roles[role] = kind === "panel" ? [{ ...route }] : { ...route };
	}
	return { version: 1, roles };
}

export function resolveConfig(config: PstackConfig | undefined, models: readonly RegistryModel[], fallback: RegistryModel | undefined, fallbackThinking?: ModelThinkingLevel) {
	const authenticatedFallback = fallback && validateModelId(modelKey(fallback), models) ? fallback : models[0];
	const fallbackRoute = authenticatedFallback ? { model: modelKey(authenticatedFallback), thinking: selectThinking(authenticatedFallback, fallbackThinking) } : undefined;
	const routing: Partial<Record<Role, ModelRoute | ModelRoute[]>> = {};
	const invalid: string[] = [];
	for (const [role, kind] of Object.entries(ROLE_SPECS) as [Role, (typeof ROLE_SPECS)[Role]][]) {
		const configured: unknown = config?.roles?.[role];
		const values = isRoute(configured) ? [configured] : Array.isArray(configured) ? configured : [];
		const valid: ModelRoute[] = [];
		for (const value of values) {
			if (!isRoute(value)) {
				invalid.push(`${role}: malformed route`);
				continue;
			}
			const model = models.find((candidate) => modelKey(candidate) === value.model);
			if (!model) invalid.push(`${role}: ${value.model}`);
			else if (!supportedThinking(model).includes(value.thinking)) invalid.push(`${role}: ${value.model} (${value.thinking})`);
			else valid.push(value);
		}
		if (valid.length > 0) routing[role] = kind === "panel" ? valid : valid[0];
		else if (fallbackRoute) routing[role] = kind === "panel" ? [{ ...fallbackRoute }] : { ...fallbackRoute };
	}
	return { routing, invalid, source: config ? "user-config-with-authenticated-fallbacks" : "authenticated-current-or-available-fallback" } as const;
}
