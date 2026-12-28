# Universal Communication SDK agent instructions

## Start each session

Read this file, `.agent/NEXT.md`, and `.agent/STATE.md`; check `git status --short` and `git log -3 --oneline`. Read `.agent/CONTEXT.md` or `.agent/MAP.md` only when the task needs them. Open relevant source, tests, contracts, and detailed docs on demand. Check for nested `AGENTS.md` in the affected path. Treat Git and code as authoritative when saved context is stale. Do not routinely reload the master specification or scan the whole repository.

## Engineering boundaries

Keep core independent of frameworks, database drivers, and providers; adapters own those dependencies. Preserve host data, UI, auth, and database ownership. Derive tenant and actor from trusted host identity; enforce permission and feature gates on the server and worker. Keep secrets server-side and out of source, client bundles, logs, and test output. Use stable idempotency, transactional writes, queue leases and fences, and `unknown` state for ambiguous provider outcomes. Mock first; never call a live provider in CI. Ask before actual SMS spending, destructive changes, or production database migration; preview and back up any approved migration. Do not infer provider API fields or claim production readiness without direct evidence.

## Change and validation

Work from `.agent/NEXT.md`, loading only affected files. Add focused error and tenant tests when changing behavior. Update contracts, OpenAPI, feature status, docs, and Changesets for public API changes. Run targeted checks during development and full required gates before release. Record actual results and limits. See `RELEASE_GUIDE.md`: scope is `@mobinkaram`; keep package manifests and `release-readiness.json` gates private/false until verified. The root workspace stays private. Publish only after all gates pass through the protected workflow and reviewed npm bootstrap; never commit npm tokens.

## End each session

Update `.agent/STATE.md` and `.agent/NEXT.md`; adjust `.agent/BACKLOG.md` when priorities change and `.agent/MAP.md` when paths change. Preserve unrelated work and keep these files short. Detailed architecture and requirements remain in `README.md`, `docs/`, `IMPLEMENTATION_STATUS.md`, and the supplied master prompt.
