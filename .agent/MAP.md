# Focused map

| Area | Entry points | Tests / reference |
|---|---|---|
| Core SMS, queue, templates | `packages/core/src/index.ts`, `templates.ts` | `packages/core/test/`, `docs/06-Data-and-Reliability.md` |
| In-memory store | `packages/storage-memory/src/index.ts` | core tests |
| SQLite and migrations | `packages/storage-sqlite/src/index.ts`, `storage/sqlite/migrations/001_initial.sql` | `packages/storage-sqlite/test/`, `docs/12-NextJS-SQLite-Runbook.md` |
| Provider/mock/delivery | `packages/provider-*/src/`, `packages/storage-sqlite/src/delivery.ts` | provider tests, `docs/05-Adapters-and-Providers.md` |
| HTTP and Next | `packages/server-http/src/index.ts`, `packages/nextjs/src/`, `apps/demo-nextjs/app/api/ucs/v1/sms/` | `packages/server-http/test/`, `scripts/test-nextjs-consumer.mjs` |
| Worker | `packages/node/src/index.ts` | `packages/node/test/` |
| Design contracts | `contracts/src/`, `schemas/openapi.json`, `schemas/features.json` | `tests/validate_design.py`, `docs/07-API.md` |
| Release/site | `RELEASE_GUIDE.md`, `release-readiness.json`, `.github/workflows/`, `website/` | `scripts/validate-packages.mjs`, `scripts/test-consumer.mjs` |

Use `rg -n 'symbol' <area>` to locate a narrow path; exclude generated output.
