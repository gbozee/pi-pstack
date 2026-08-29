---
name: pstack-reflect
description: Spawn three parallel review subagents over the active transcript, surface learnings, and route each to a concrete edit on an existing skill. Use when the user says reflect.
disable-model-invocation: true
---

# Reflect

Mine the current conversation for durable learnings, then route them into skill edits.

## When to invoke

- The user said "reflect" or "/reflect".
- A complex task (5+ tool calls) just landed cleanly and the recipe is worth keeping.
- The agent hit dead ends, found the working path, and the path generalizes.
- The user corrected the agent's approach mid-task.
- A non-trivial workflow emerged that isn't captured anywhere.

Skip when the conversation is trivial, off-topic, or already covered by an existing skill the parent followed correctly. One-offs are not learnings.

## Process

### 1. Locate the active transcript

The parent uses `PI_SESSION_FILE` only when the environment provides it. Otherwise use the active Pi session context to write a tight, source-labelled digest. Never search unrelated session directories or private chats. Pass the exact current-session path or digest to reviewers.

### 2. Spawn three reviewers in parallel

Launch three isolated `reviewer` lanes in one pi-subagents `workflowScript` with `runs.all([...])` and `async: true`. Use each exact validated `{ model, thinking }` route from `pstack_config`. Reviewer prompts prohibit file writes and receive a no-write tool allowlist; the parent applies approved edits. Load optional MCP or extension access only when it is available and authorized.

| Lens | Resolved role route | Prompt template |
|---|---|---|
| Judgment | reflect judgment `{ model, thinking }` | `references/judgment-reviewer.md` |
| Tooling | reflect tooling `{ model, thinking }` | `references/tooling-reviewer.md` |
| Divergent | reflect judgment `{ model, thinking }` | `references/divergent-reviewer.md` |

Pass each template verbatim, substituting the transcript path or digest where marked. Reviewers return findings in the child run result.

### 3. Synthesize

After all first passes finish, launch one isolated pi-subagents `reviewer` lane with `runs.run`, using the exact model and thinking from the validated reflect judgment/synthesizer route in `pstack_config`. Keep explicit no-edit authority and a no-write tool allowlist. Use `references/synthesizer.md` verbatim, with each reviewer's full output inlined where marked. Optional MCP access may be used for authorized citation checks. The synthesizer returns a structured Accepted / Rejected / Backlog list.

### 4. Structural enforcement check

Sanity-check the synthesizer's Accepted list. For any item that would be enforced more reliably by a lint rule, script, metadata flag, or runtime check, move it from Accepted to Backlog. The synthesizer already applies this criterion; this is a final pass before edits land. See the **pstack-principle-encode-lessons-in-structure** skill.

### 5. Apply

Before applying any Accepted edit, present the synthesizer's full Accepted/Rejected/Backlog output to the user and wait for explicit approval. The user picks which subset to apply and may redirect routings. Skill changes affect every future agent in the org; do not auto-apply.

File Backlog items only when the user or project policy explicitly authorizes tracker writes. Otherwise return the proposed entries for review. Tracker submissions and skill edits both remain subject to higher-priority approval policy.

For each approved Accepted item, follow the Routing field exactly:

- Trivial existing-skill edit (a one-line bullet, a tightened sentence, a stale fact corrected): parent does directly.
- Substantive existing-skill edit (a new section, a new pattern table, more than ~10 lines): hand to Pi skill-authoring guidance documented in this package and run its draft / test / iterate loop.
- `tune description: <skill path>` (the skill exists but didn't trigger when it should have): hand to Pi skill-authoring guidance and run its description-optimization loop.
- `new skill via Pi skill-authoring guidance: <kebab-name>`: hand creation to Pi skill-authoring guidance. Do not invent the shape ad hoc.

If your environment ships a SKILL.md validator, run it on every touched skill before declaring done. Skip this step if it doesn't.

### 6. Summarize for the user

Short list, no preamble:

- Edits applied: `<skill path>`. What changed, one line each.
- New skills created: `<skill path>`. One line each (rare).
- Backlog filed to the devex tracker: `<issue title>` (`<tags>`). One line each.
- Dropped: one line per rejected finding + reason from the synthesizer.
