# Upstream provenance

- Project: `poteto/pstack` in `cursor/plugins`
- Version: `0.9.0`
- Commit: `74dd2291e8e37b12fd6dc49b2acbd655c6bdaf12`
- Commit date: `2026-06-06T20:56:05-07:00`
- License: MIT, Lauren Tan

`upstream-manifest.json` records unique source and target mappings plus SHA-256 digests for both the upstream source and packaged target for every upstream skill, reference, playbook, script, and agent file. `npm run audit:upstream` detects target drift even without an upstream checkout. Pass a checkout to also enumerate the complete intended upstream `agents/` and `skills/` trees, reject missing or extra source entries, and compare source bytes:

```bash
node scripts/audit-upstream.mjs --source /path/to/pstack
```

To sync a later release, use a clean upstream checkout, update each mapped target deliberately, regenerate the manifest with `node scripts/generate-upstream-manifest.mjs --source /path/to/pstack`, update this file and `NOTICE`, then run `npm run verify`. The generator requires both upstream trees and every mapped target, rejects duplicate source or target mappings, and emits stable sorted JSON with source and target digests.
