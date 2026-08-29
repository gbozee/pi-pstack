import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { getSupportedThinkingLevels, StringEnum, type ModelThinkingLevel } from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIASES, activationMessage, type Alias } from "../src/aliases.ts";
import {
	CONFIG_PATH,
	ROLE_SPECS,
	configForModel,
	modelKey,
	readConfig,
	readConfigDocument,
	resolveConfig,
	selectThinking,
	validateConfig,
	writeConfig,
	type ModelRoute,
	type PstackConfig,
	type RegistryModel,
	type Role,
} from "../src/config.ts";
import { applyTodoAction } from "../src/todos.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

function registryModels(ctx: Pick<ExtensionCommandContext, "modelRegistry">): RegistryModel[] {
	return ctx.modelRegistry.getAvailable().map((model) => ({
		provider: model.provider,
		id: model.id,
		name: model.name,
		supportedThinking: getSupportedThinkingLevels(model),
	}));
}

async function chooseThinking(ctx: ExtensionCommandContext, label: string, model: RegistryModel, preferred?: ModelThinkingLevel): Promise<ModelThinkingLevel | undefined> {
	const options = [...(model.supportedThinking ?? [])];
	const preferredLevel = selectThinking(model, preferred);
	const ordered = [preferredLevel, ...options.filter((level) => level !== preferredLevel)];
	const selected = await ctx.ui.select(`${label}: thinking level (recommended: ${preferredLevel})`, ordered);
	return selected as ModelThinkingLevel | undefined;
}

async function setup(pi: ExtensionAPI, args: string, ctx: ExtensionCommandContext): Promise<void> {
	const availableModels = ctx.modelRegistry.getAvailable();
	if (availableModels.length === 0) {
		ctx.ui.notify("No authenticated models are available. Configure a Pi provider first.", "error");
		return;
	}
	const available = registryModels(ctx);
	if (args.trim() === "--auto") {
		const current = ctx.model;
		const selectedModel = current && availableModels.some((item) => modelKey(item) === modelKey(current)) ? current : availableModels[0];
		const selected = available.find((item) => modelKey(item) === modelKey(selectedModel))!;
		const effectiveThinking = ctx.thinkingLevel ?? pi.getThinkingLevel();
		await writeConfig(configForModel(selected, effectiveThinking), available);
		ctx.ui.notify(`Pstack routing saved to ${CONFIG_PATH} using ${modelKey(selected)} at ${selectThinking(selected, effectiveThinking)} thinking.`, "info");
		return;
	}
	if (args.trim()) {
		ctx.ui.notify("Usage: /setup-pstack [--auto]", "warning");
		return;
	}
	if (!ctx.hasUI) {
		ctx.ui.notify("Interactive setup requires the Pi TUI. Use /setup-pstack --auto in headless mode.", "error");
		return;
	}
	const current = await readConfig();
	const options = available.map((model) => modelKey(model));
	const roles: PstackConfig["roles"] = {};
	for (const [role, kind] of Object.entries(ROLE_SPECS) as [Role, (typeof ROLE_SPECS)[Role]][]) {
		const existing = current?.roles?.[role];
		const existingRoutes = Array.isArray(existing) ? existing : existing ? [existing] : [];
		const existingLabel = existingRoutes.map((route) => `${route.model}@${route.thinking}`).join(", ");
		const selectedId = await ctx.ui.select(`${role}${existingLabel ? ` (current: ${existingLabel})` : ""}`, options);
		if (!selectedId) {
			ctx.ui.notify("Setup cancelled; existing configuration was not changed.", "info");
			return;
		}
		const selectedModel = available.find((model) => modelKey(model) === selectedId)!;
		const thinking = await chooseThinking(ctx, role, selectedModel, existingRoutes.find((route) => route.model === selectedId)?.thinking);
		if (!thinking) {
			ctx.ui.notify("Setup cancelled; existing configuration was not changed.", "info");
			return;
		}
		const route: ModelRoute = { model: selectedId, thinking };
		if (kind === "single") {
			roles[role] = route;
			continue;
		}
		const panel = [route];
		let remaining = options.filter((option) => option !== selectedId);
		while (remaining.length > 0 && await ctx.ui.confirm(`${role}: ${panel.length} model${panel.length === 1 ? "" : "s"}`, "Add another independent panel model?")) {
			const additionalId = await ctx.ui.select(`Add to ${role}`, remaining);
			if (!additionalId) {
				ctx.ui.notify("Setup cancelled; existing configuration was not changed.", "info");
				return;
			}
			const additionalModel = available.find((model) => modelKey(model) === additionalId)!;
			const additionalThinking = await chooseThinking(ctx, `${role} (${additionalId})`, additionalModel, existingRoutes.find((item) => item.model === additionalId)?.thinking);
			if (!additionalThinking) {
				ctx.ui.notify("Setup cancelled; existing configuration was not changed.", "info");
				return;
			}
			panel.push({ model: additionalId, thinking: additionalThinking });
			remaining = remaining.filter((option) => option !== additionalId);
		}
		roles[role] = panel;
	}
	const next: PstackConfig = { version: 1, roles };
	const errors = validateConfig(next, available);
	if (errors.length > 0) {
		ctx.ui.notify(`Configuration not saved: ${errors.join("; ")}`, "error");
		return;
	}
	if (!(await ctx.ui.confirm("Save pstack routing?", `Write validated model and thinking routes to ${CONFIG_PATH}?`))) {
		ctx.ui.notify("Setup cancelled; existing configuration was not changed.", "info");
		return;
	}
	await writeConfig(next, available);
	ctx.ui.notify(`Pstack routing saved to ${CONFIG_PATH}.`, "info");
}

export default function pstackExtension(pi: ExtensionAPI) {
	for (const [alias, skill] of Object.entries(ALIASES) as [Alias, string][]) {
		pi.registerCommand(alias, {
			description: `Activate the ${skill} skill`,
			handler: async (args, ctx) => {
				const location = join(packageRoot, "skills", skill, "SKILL.md");
				let content: string;
				try {
					content = await readFile(location, "utf8");
				} catch {
					ctx.ui.notify(`Cannot activate ${skill}: packaged SKILL.md is missing.`, "error");
					return;
				}
				const message = activationMessage(alias, args, content, location);
				pi.sendUserMessage(message, ctx.isIdle() ? undefined : { deliverAs: "followUp" });
			},
		});
	}

	pi.registerCommand("setup-pstack", {
		description: "Configure authenticated pstack model and thinking routing (--auto for safe defaults)",
		handler: (args, ctx) => setup(pi, args, ctx),
	});

	pi.registerCommand("pstack-doctor", {
		description: "Report pstack configuration and optional capabilities",
		handler: async (_args, ctx) => {
			const available = registryModels(ctx);
			const document = await readConfigDocument();
			const configExists = existsSync(CONFIG_PATH);
			const errors = [...(document.error ? [document.error] : []), ...(document.config ? validateConfig(document.config, available) : [])];
			const tools = new Set(pi.getAllTools().map((tool) => tool.name));
			const skillCount = Object.values(ALIASES).filter((skill) => existsSync(join(packageRoot, "skills", skill, "SKILL.md"))).length;
			const herdr = process.env.HERDR_ENV === "1" && !!process.env.HERDR_PANE_ID;
			const parentCoordination = tools.has("intercom") || tools.has("subagent_supervisor");
			const lines = [
				`skills: ${skillCount}/${Object.keys(ALIASES).length} alias targets present`,
				`config: ${document.config && errors.length === 0 ? "valid" : configExists ? `invalid (${errors.join("; ")}); authenticated current/available fallback applies` : "absent; authenticated current/available fallback applies"}`,
				`models: ${available.length} authenticated / ${ctx.modelRegistry.getAll().length} registered`,
				`pi-subagents: ${tools.has("subagent") ? "available" : "optional dependency not detected (requires >=0.45.0)"}`,
				`Herdr: ${herdr ? "gated environment detected; use only explicitly gated persistent peers" : "not detected; requires HERDR_ENV=1 and HERDR_PANE_ID"}`,
				`Parent coordination: ${parentCoordination ? "intercom/subagent supervisor available for decisions and progress" : "not detected; ordinary Pi/user clarification applies"}`,
				"security: no credentials or environment values displayed",
			];
			ctx.ui.notify(lines.join("\n"), errors.length > 0 ? "warning" : "info");
		},
	});

	pi.registerTool({
		name: "pstack_config",
		label: "Pstack Config",
		description: "Return authenticated pstack model + thinking routing and optional orchestration capability guidance. Never returns credentials.",
		parameters: Type.Object({}),
		async execute(_id, _params, _signal, _update, ctx) {
			const available = registryModels(ctx);
			const currentModel = ctx.model;
			const current = currentModel ? available.find((model) => modelKey(model) === modelKey(currentModel)) : undefined;
			const document = await readConfigDocument();
			const resolved = resolveConfig(document.config, available, current, ctx.thinkingLevel ?? pi.getThinkingLevel());
			const configDiagnostics = [...(document.error ? [document.error] : []), ...(document.config ? validateConfig(document.config, available) : [])];
			const tools = new Set(pi.getAllTools().map((tool) => tool.name));
			const herdr = process.env.HERDR_ENV === "1" && !!process.env.HERDR_PANE_ID;
			const result = {
				...resolved,
				configDiagnostics,
				policy: {
					boundedFanout: tools.has("subagent") ? "Use pi-subagents workflowScript with runs.run/runs.all and async:true." : "pi-subagents >=0.45.0 is optional and not detected; work serially.",
					herdr: herdr ? "Available only for explicitly gated long-lived visible or cross-project peers; pi-pstack itself exposes no raw Herdr spawn tool (other installed packages may)." : "Unavailable and not required; HERDR_ENV=1 and HERDR_PANE_ID are both required.",
					parentCoordination: tools.has("intercom") || tools.has("subagent_supervisor") ? "Use intercom/subagent supervisor only for decisions and meaningful progress. Children may receive contact_supervisor guidance." : "Unavailable; clarify with the user normally.",
					isolation: "Keep reviewer/candidate first passes isolated and exactly one writer per worktree. Reviewer and scout agents have explicit no-edit authority.",
				},
			};
			return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], details: result };
		},
	});

	pi.registerTool({
		name: "pstack_todo",
		label: "Pstack Todo",
		description: "Persist or inspect a small project-local todo list for pstack playbook phase tracking.",
		parameters: Type.Object({
			action: StringEnum(["list", "add", "update", "clear"] as const),
			id: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
			text: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
			status: Type.Optional(StringEnum(["pending", "in-progress", "done"] as const)),
		}),
		async execute(_id, params, _signal, _update, ctx) {
			if (params.action === "add" && !params.text) throw new Error("text is required for add");
			if (params.action === "update" && !params.id) throw new Error("id is required for update");
			const todos = await applyTodoAction(ctx.cwd, params.action === "add"
				? { action: "add", id: params.id, text: params.text!, status: params.status }
				: params.action === "update"
					? { action: "update", id: params.id!, text: params.text, status: params.status }
					: { action: params.action });
			return { content: [{ type: "text", text: todos.length ? todos.map((todo) => `[${todo.status}] ${todo.id}: ${todo.text}`).join("\n") : "No pstack todos." }], details: { todos } };
		},
	});
}
