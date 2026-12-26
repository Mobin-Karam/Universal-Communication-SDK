# 13 — ADR & sources
[[../README]]
| ADR | decision | alternative / tradeoff |
|---|---|---|
| 001 | Hexagonal modular monolith first | microservice adds ops before demand |
| 002 | HTTP facade + server/client split | direct browser provider insecure |
| 003 | durable ledger + queue; unknown on ambiguous | exactly-once not guaranteed by remote API |
| 004 | tenant scope even single tenant | later tenancy migration risky |
| 005 | host auth, contacts, events injected | no assumptions about schemas |
| 006 | SQLite local first | distributed DB necessary at scale |
| 007 | feature entitlement + server enforcement | frontend-only flags insecure |
| 008 | public manifest separate secrets | dynamic configuration without credential exposure |
| 009 | opt-in live testing | mock tests cannot prove real provider behavior |
| 010 | one channel first, generic registry | premature common denominator avoided |
## Primary docs consulted 2026-12-26
- Next.js route handlers: https://nextjs.org/docs/15/app/getting-started/route-handlers-and-middleware — Web Request/Response routing in App Router; target installed version to verify.
- SQLite WAL: https://sqlite.org/wal.html — WAL needs same-host access; not multi-host network filesystem.
- IPPanel: https://ippanelcom.github.io/Edge-Document/docs/ — access keys and auth; https://ippanelcom.github.io/Edge-Document/docs/send/webservice/ and https://ippanelcom.github.io/Edge-Document/docs/send/pattern/ — documented send variants.
- Kavenegar: https://kavenegar.com/rest.html — single-text send fields, local ID, response and status codes.
- SMS.ir: https://sms.ir/rest-api/ — bulk endpoint, authentication header, per-recipient IDs and error codes.
- Mediana: https://apidoc.mediana.ir/ — published Postman collection for normal SMS request and success envelope.
Other provider links in [[05-Adapters-and-Providers]] are discovery candidates from earlier discussion. These four provider contracts have fixture-only tests; no real account or live behavior was verified. The docs are versionless and should be rechecked before a release. Architectural decisions are proposed, not claims of universal SDK compatibility.
