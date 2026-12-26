# 14 — Requirements traceability
[[../README]]
| requirement | design | artifact | test plan |
|---|---|---|---|
| FR-01 | [[10-CLI-and-Configuration]] | example JSON | dry-run/conflict |
| FR-02,13 | [[05-Adapters-and-Providers]] | provider.ts | fixture/probe |
| FR-03,04 | [[02-Software-Design-Specification]] | domain.ts, OpenAPI | consent/dedupe/pattern |
| FR-05,06 | [[06-Data-and-Reliability]] | SQL, ports.ts | replay, recurrence |
| FR-07,08 | [[06-Data-and-Reliability]] | provider.ts, queue schema | crash, DLR |
| FR-09 | [[08-Security-and-Tenancy]] | common.ts, composite FK | IDOR |
| FR-10,11 | [[07-API]] | feature manifest | flags, pagination |
| FR-12 | [[09-Frontend]] | public API DTOs | React remote |
| FR-14 | [[03-Monorepo-and-Integration]] | contracts | adapter suite |
| FR-15 | [[12-NextJS-SQLite-Runbook]] | schema | backup/reconcile |
## Verification status
The repository now includes an alpha runtime in `packages/`: manual text enqueue, SQLite and memory stores, a guarded SQLite migration runner, mock dispatch, queue recovery, Node worker loop, HTTP boundary and Next.js route wrapper. Kavenegar, SMS.ir, IPPanel Edge and Mediana single-text adapters have mocked HTTP tests against their documented contracts, without live validation. The mock-only Next.js app under `apps/demo-nextjs` integrates the route with host-owned users and sessions. Focused runtime tests are recorded in [[../IMPLEMENTATION_STATUS]]. There is no reusable React component package, deployed standalone worker service or CLI. The original contracts and feature manifest remain a broader design target; they are not fully implemented by this alpha path.
