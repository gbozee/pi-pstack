---
name: pstack-setup-pstack
description: Configure validated Pi provider/model and thinking-level routing for pstack roles. Use the /setup-pstack command rather than editing configuration by hand.
---

# Setup pstack

Use `/setup-pstack` for safe interactive configuration. It enumerates authenticated models from Pi's live model registry, asks for each routing role and a thinking level supported by each selected model, validates every exact `{ model, thinking }` route, asks for confirmation, and atomically writes `~/.pi/agent/pstack.json` with owner-only permissions. Panel roles retain a separate thinking level for every model. Cancellation leaves the existing file unchanged.

Use `/setup-pstack --auto` for non-interactive setup. Auto mode routes every role to the current authenticated Pi model, or the first authenticated available model when the current model is unavailable. It preserves the current effective thinking level when supported and otherwise selects a supported level. It performs the same validation before persistence.

Use `/pstack-doctor` to inspect configuration health without displaying API keys, tokens, environment values, or other credentials. The model-visible `pstack_config` tool resolves configured routes, reports malformed and registered-but-unauthenticated routes, and falls back only to an authenticated current or available model.

Do not write unvalidated IDs. Do not infer entitlement from model names or documentation. Re-run setup after provider or model registry changes.
