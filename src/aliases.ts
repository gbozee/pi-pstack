export const ALIASES = {
	"poteto-mode": "pstack-poteto-mode",
	how: "pstack-how",
	why: "pstack-why",
	architect: "pstack-architect",
	arena: "pstack-arena",
	interrogate: "pstack-interrogate",
	reflect: "pstack-reflect",
	tdd: "pstack-tdd",
	unslop: "pstack-unslop",
	"automate-me": "pstack-automate-me",
	"figure-it-out": "pstack-figure-it-out",
	"show-me-your-work": "pstack-show-me-your-work",
	"typescript-best-practices": "pstack-typescript-best-practices",
} as const;

export type Alias = keyof typeof ALIASES;

export function activationMessage(alias: Alias, args: string, content?: string, location?: string): string {
	const skill = ALIASES[alias];
	const request = args.trim();
	if (content && location) {
		const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
		const invocation = `<skill name="${skill}" location="${location}">\nReferences are relative to ${location.replace(/\/SKILL\.md$/, "")}.\n\n${body}\n</skill>`;
		return request ? `${invocation}\n\n${request}` : invocation;
	}
	return `Activate the \`${skill}\` skill for this turn. Read its SKILL.md and follow it, including referenced playbooks or principles that apply. Pstack autonomy remains subordinate to all higher-priority safety, project, and maintainer instructions.${request ? `\n\nUser request: ${request}` : ""}`;
}
