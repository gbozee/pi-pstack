### Opening a PR

Use this playbook only when the user requested a PR or the active project policy explicitly authorizes creating one. Otherwise prepare the branch, verification evidence, and proposed PR text without pushing or creating remote resources.

**Worktree.** Work from a git worktree off main; subagents inherit it. Multiple pi-subagents workflow lanes on the same branch each get their own worktree, or `git fetch && git reset --hard origin/<branch>` between them. Dirty branch with unrelated work: patch out, fresh worktree, apply. Snarled worktree: reset from main, redo minimally.

**Commits.** Commit liberally; rebase into small, ordered commits before opening PRs. Each commit is a future PR: landable, ordered to tell the story. Amend when the fix belongs in a just-made commit; new commit when separable.

**PRs.** Run a diff-cleanup pass before commit; use the optional `deslop` skill only when installed. Apply the **pstack-unslop** skill to the PR description and commit bodies. Prefer small ordered slices. Use the team's stacking tool only when available and authorized. Run `gh pr view <number>` before referencing existing PR status. Rebase on `main` only when project policy permits. After an authorized PR is opened, monitor with `gh`/CI or an explicitly installed review-monitoring extension; push back when feedback drifts from intent.

A child authorized to open a PR runs `pstack-interrogate` and a diff-cleanup pass, returns the URL, and does not monitor indefinitely. The parent retains orchestration and approval authority.
