# Next actionable task

Finish the **already modified versioned text-template slice**; do not restart it or discard the dirty worktree. Relevant files: `packages/{core,storage-memory,storage-sqlite,server-http}/`, `apps/demo-nextjs/app/api/ucs/v1/sms/`, `contracts/src/`, `schemas/`, `website/`, `scripts/test-nextjs-consumer.mjs`.

Align the implemented template routes and `kind: "template"` send with TypeScript contracts, OpenAPI, feature manifest, docs/site, and a Changeset. Document that plain-text substitution snapshots rendered text; provider-approved patterns and template UI/automation remain separate. Verify error/tenant/rollback behavior, full formatting/lint/typecheck/tests/build/design/docs/package/clean Node+Next consumer checks and production dependency audit. Update status, commit/push, and verify CI/docs deployment. Keep npm gated; no live Mediana access exists.
