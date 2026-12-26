# 11 — Testing & Roadmap
[[../README]]
## Verification layers
| Suite | Test cases | exit gate |
|---|---|---|
| Unit | normalization, template var schema, feature DAG, state machine, segment encoding, permissions | deterministic no external I/O |
| Storage contract | tenant isolation, atomic enqueue, rollback, uniqueness, claim lease/fence, cursor | every storage/ORM combination |
| Provider contract | send, partial acceptance, errors/429, timeout ambiguity, mapping/status, optional methods | fixture + documented capability |
| Integration | Next.js auth + API + SQLite + mock + worker, outbox replay | no duplicate known delivery |
| E2E | setup, activate, compose, schedule, cancel, history, RTL, keyboard | Playwright target |
| Chaos | crash before/after dispatch, lease expiry, clock skew, provider 5xx, DB busy, key rotation | unknown and recovery invariants |
| Security | cross-tenant IDOR, SSRF, secret log, CSRF, quota, replay, malicious CSV | no leak or unauthorized send |
| Load | 100 concurrent admins, backlog 10k synthetic recipients, bounded batches | measure/publish p95 + DB lock metrics |
| Live opt-in | single consenting number/account with cap | record timestamp, sanitized status, cost |
## Release gates
P0: contracts & migration verified; P1: mock embedded end-to-end; P2: official provider docs pinned, integration real authorized; P3: event outbox/schedule + recovery; P4: full UI and CLI; P5: second DB/framework contract suite; P6: multi-tenant and operational review. No claim ready across arbitrary runtime. Version release with change notes, deprecation and upgrade rollback.
## Roadmap
| phase | deliverable | definition of done |
|---|---|---|
| 0 | design/contracts | present packet; validate static artifacts |
| 1 | core + SQLite + Next.js + mock | install demo, manual enqueue/dispatch/history |
| 2 | IPPanel/Kavenegar/SMS.ir/Mediana | independently verified credentials, safe send, status |
| 3 | template, automation, scheduler | outbox replay and crash tests |
| 4 | bulk/campaign/inbox/analytics | opt-out, approvals, capabilities |
| 5 | React headless and remote Node | UI in React Vite against service; no secrets bundle |
| 6 | PG/MySQL, Prisma/Drizzle | shared contract suite, migration |
| 7 | CLI/plugins, tenancy, ops | dry-run, tenant tests, documented upgrade |
| 8 | other runtimes/DBs/channels | compatibility per adapter; not automatic |
## Deliverable checks
Run python3 tests/validate_design.py and node --experimental-strip-types --check on contracts (Node version permitting); these validate schema/metadata and TS syntax, *not* TypeScript semantic compilation or actual SDK behavior. Typecheck via tsc --noEmit after installing TypeScript in dev environment; no dependency installation assumed.
