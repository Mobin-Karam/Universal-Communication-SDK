# AGENTS.md — Universal Communication SDK
Read README and docs/01,02,03,04,06,08 before changes. This repository is a design starter; do not claim production readiness. First inspect host: existing routes, auth, UI, ORM, DB, runtime. Ask before destructive changes or actual live SMS/spend. Preserve host data/UI; no secrets in source/client/logs. Keep core independent; only adapters import frameworks/drivers. Keep tenant scope explicit and fail closed. Use stable idempotency, transactional outbox, lease/fence, unknown state on ambiguity. Use mock first. Never make live provider calls in CI.
Implement phase by phase:
1. Contract package + schema versions, mock, storage tests.
2. Next.js node server bridge + SQLite queue, manual send/hist.
3. verified provider adapters individually, no inferred API fields.
4. automation/scheduler and UI, then additional adapters.
Every commit: update manifest/docs/test status; add tests for error and tenant; run static validation and actual typecheck/CI where possible. Explain limitations. No blanket support claim. All endpoints permission and feature gated. Never run migrations on prod without preview backup/confirmation. API changes SemVer and OpenAPI. No foreign DB transactions over HTTP.

Release work: use the confirmed `@mobinkaram` scope and [RELEASE_GUIDE.md](RELEASE_GUIDE.md). Keep package manifests private and `release-readiness.json` gates false until each claim has direct evidence. A green alpha test suite does not authorize publication. Never add npm tokens to source or workflows; use a protected GitHub environment and npm trusted publishing after the separately reviewed first-publish bootstrap.
