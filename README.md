# pi-pstack

A native Pi package port of [poteto/pstack v0.9.0](https://github.com/cursor/plugins/tree/main/pstack). It preserves pstack's “go deep first” workflows while using Pi skills, extensions, model registry, session context, and bounded pi-subagents orchestration.

## Install

Review the package first. Pi extensions execute with your user account's filesystem access.

Install the tagged GitHub release and bounded-fanout runtime:

```bash
pi install git:github.com/gbozee/pi-pstack@v0.1.0
pi install npm:pi-subagents
```

For local development:

```bash
pi install /absolute/path/to/pi-pstack
```

An npm package name is reserved in the manifest but is not published by this repository yet.

`pi-subagents` is optional at install time and must be version 0.45.0 or newer. Version 0.45.0 already supports `workflowScript` and the `pi.subagents.agents` manifest convention; newer compatible versions are also supported. The optional peer range does not install or pin a private copy. Pstack degrades to serial work without it. Herdr and Intercom are also optional.

## Commands

The extension maps friendly commands to collision-safe internal skills:

| Command | Skill |
| --- | --- |
| `/poteto-mode` | `pstack-poteto-mode` |
| `/how` | `pstack-how` |
| `/why` | `pstack-why` |
| `/architect` | `pstack-architect` |
| `/arena` | `pstack-arena` |
| `/interrogate` | `pstack-interrogate` |
| `/reflect` | `pstack-reflect` |
| `/tdd` | `pstack-tdd` |
| `/unslop` | `pstack-unslop` |
| `/automate-me` | `pstack-automate-me` |
| `/figure-it-out` | `pstack-figure-it-out` |
| `/show-me-your-work` | `pstack-show-me-your-work` |
| `/typescript-best-practices` | `pstack-typescript-best-practices` |
| `/setup-pstack` | validated interactive model + thinking routing |
| `/setup-pstack --auto` | route all roles to the current authenticated model |
| `/pstack-doctor` | capability and configuration health without secrets |

Arguments after a workflow alias are preserved as the user request. All 34 upstream skills are packaged with `pstack-` names, including every principle and supporting skill. If another package owns a generic alias and Pi gives this package a numeric collision suffix, the stable fallback is `/skill:pstack-<name>` (for example `/skill:pstack-how` or `/skill:pstack-automate-me`).

## Model routing

Configuration lives at `~/.pi/agent/pstack.json`. Do not hand-edit it unless necessary. Each role stores a structured `{ "model": "provider/id", "thinking": "level" }` route; panel roles store arrays of those objects so every model retains its own thinking level. Interactive setup lists only authenticated models from Pi's live registry, asks for a thinking level supported by each selected model, supports multiple distinct models for panel roles, confirms before writing, and persists atomically with mode `0600`. Auto mode uses the current authenticated model, or the first authenticated model, and preserves the current effective thinking level when that model supports it.

The model-visible `pstack_config` tool returns resolved model + thinking routing. Registered-but-unauthenticated, stale, malformed, or unsupported routes are reported invalid. Fallback uses only an authenticated current model or authenticated available model; it never silently routes to a merely registered model.

## Phase tracking

`pstack_todo` stores a small list at `<project>/.pi-pstack/todo.json`. Its actions are `list`, `add`, `update`, and `clear`; statuses are `pending`, `in-progress`, and `done`. Read-modify-write operations use Pi's per-file mutation queue and generated IDs use UUIDs, preventing lost updates and routine collisions. Add `.pi-pstack/` to project ignore rules if the repository has its own ignore policy. The tool does not access global session history.

## Orchestration policy

- pi-subagents is the default bounded fanout surface. Use `workflowScript`, `runs.run`, `runs.all`, and `async: true`.
- Candidate and reviewer first passes stay isolated. Exactly one writer owns a worktree.
- Herdr is detected only when `HERDR_ENV=1` and `HERDR_PANE_ID` are both present, and is only for explicitly gated long-lived, visible, or cross-project Pi peers. Pi-pstack itself exposes no raw Herdr spawn tool; another explicitly installed package may expose one. Herdr is never required.
- Parent coordination is detected through `intercom` or `subagent_supervisor`, and is only for decisions and meaningful progress. Child agents may be given `contact_supervisor` guidance. Ordinary user clarification works when parent coordination is absent.
- Pi missions, schedules, and bounded background runs replace unbounded loop assumptions.

The packaged `pstack-poteto-agent` is discovered by pi-subagents through `pi.subagents.agents` and reads the namespaced poteto skill before working.

## Optional equivalents

Upstream references to built-in Cursor helpers were adapted as follows:

- Skill authoring uses Pi's `SKILL.md` format and this package's authoring playbook. A dedicated skill-authoring package may be installed, but is not assumed.
- Diff cleanup uses an ordinary review pass; a `deslop` package is optional.
- PR monitoring uses `gh`/CI or an explicitly installed monitoring extension.
- UI/CLI control uses project browser automation, PTY tooling, or explicitly installed Pi control packages.
- Current transcript work uses `PI_SESSION_FILE` when provided, otherwise the active Pi session context.

## Security

Pstack autonomy is subordinate to system, developer, project, maintainer, and user rules. It does not grant permission to deploy, force-push, delete data, message customers, update trackers, or perform other external/high-impact actions. The doctor and config tools never return API keys, tokens, auth headers, or environment values. Model setup validates identifiers without reading credentials. Persistent todos are project-local. Review package source and skill instructions before installation.

## Development and verification

```bash
npm install
npm run verify
node scripts/audit-upstream.mjs --source /tmp/poteto-plugins/pstack
```

`verify` audits port coverage and target drift, validates skill frontmatter, namespacing, and relative Markdown references, rejects active Cursor-only execution tokens, runs unit tests and typechecking, loads the extension through Pi's offline RPC startup without a model call, and creates an `npm pack` archive in a temporary directory to verify its inventory.

See [UPSTREAM.md](UPSTREAM.md), [NOTICE](NOTICE), and [LICENSE](LICENSE) for provenance and MIT attribution.
