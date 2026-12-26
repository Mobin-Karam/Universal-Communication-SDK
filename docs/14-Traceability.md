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
The ZIP includes source contracts, SQL, JSON manifest, OpenAPI starter, validation script. No runtime use cases, Provider API implementations, React components, worker or CLI included. Static checks logged in VALIDATION.md. Reference links and planned app code not installation. All feature and compatibility entries remain planned until implementation and tests.
