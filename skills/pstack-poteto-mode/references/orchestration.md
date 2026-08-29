# Native Pi orchestration policy

Use pi-subagents as the default bounded fanout surface. Launch through `workflowScript`. Use `return runs.run("lane", { agent, task })` for one child and `return runs.all([...])` for parallel lanes. Set `async: true` unless the result must block the current turn. Read role routing with `pstack_config`; pass each authenticated route's exact model ID and paired thinking level.

Candidates and reviewers produce their first passes in isolated child contexts. Do not show one candidate another candidate's first answer. Synthesize only after all first passes finish. Assign exactly one writer to a worktree. Reviewers and scouts do not edit. A later writer may apply the parent's accepted synthesis.

Herdr is optional. Detect it only when `HERDR_ENV=1` and `HERDR_PANE_ID` are both present, and use it only for long-lived visible or cross-project Pi peers. Pi-pstack itself exposes no raw Herdr spawning tool; another explicitly installed package may expose one. Outside that environment, use pi-subagents or work serially.

Parent coordination is optional and detected through `intercom` or `subagent_supervisor`, not `contact_supervisor`. Use it only for blocking decisions and meaningful progress, never as a general task transport. A bounded child may still be instructed to call `contact_supervisor`; keep that child guidance. Without parent coordination, use ordinary Pi/user clarification.

For durable unattended work, use pi-subagents missions, schedules, or bounded async background runs. Define an exit condition and inspect receipts. Never substitute an unbounded spawning loop.
