# 05 — Adapter catalog & providers
[[../README]]
| Port | مسئولیت | هدف |
|---|---|---|
| Storage/UoW | scoped repositories, transactions | existing SQLite driver |
| ORM | map host client to storage | Prisma/Drizzle |
| SmsProvider | send/pattern/status/balance/inbox | registry |
| Auth/Authorization/Tenant | verified principal, policies, scope | host session/RBAC |
| Contact/User | scoped search/resolve | host users |
| Queue | enqueue/claim/renew/finish | durable lease |
| Scheduler | due occurrences | cron |
| EventBus | reliable delivery | transactional outbox |
| SecretStore/Crypto | encrypted refs, rotate | env key + AEAD |
| Clock/ID | UTC time, IDs | deterministic tests |
| Http | bounded allowlisted requests | fetch |
| Cache | namespaced TTL | optional memory/redis |
| Logger/Metrics | redact, bounded labels | telemetry |
| FileStorage | scoped import/export | storage |
| Notification | internal alerts | host |
| Theme/I18n | design tokens/translations | UI slots |
| Webhook verifier | raw bytes/signature/replay | provider-specific |
Framework: Web Request → auth/validation/use case → Response. ORM adapter produces port not generic dynamic SQL. See [ports.ts](../contracts/src/ports.ts) and [provider.ts](../contracts/src/provider.ts).
## DB compatibility
SQLite, Postgres, MySQL/MariaDB, SQL Server, Oracle, LibSQL/Turso, D1, MongoDB, Firestore, DynamoDB, Supabase(Postgres), memory targets. Verify atomic conditional write, uniqueness, fencing, tenant constraints, indexes, transaction/outbox semantics; lacking capacity → reject feature. NoSQL partition tenant and conditional/transactional operations. Memory test only. Prisma, Drizzle, TypeORM, Sequelize, Kysely, Knex, Mongoose mapped per DB, not arbitrary combination. Switching DB requires export/validate/migrate/cutover/reconcile and rollback backup.
## Providers (all adapters planned)
| Provider | public docs entry | proposed fields | evidence |
|---|---|---|---|
| IPPanel Edge | https://ippanelcom.github.io/Edge-Document/docs/ | key/token, fromNumber | docs retrieved; auth format per endpoint |
| Kavenegar | https://kavenegar.com/rest.html | apiKey, sender | candidate |
| SMS.ir | https://sms.ir/rest-api/ | apiKey, lineNumber | candidate |
| Mediana | https://apidoc.mediana.ir/ | apiKey, sender | candidate |
| MeliPayamak | https://payamak-panel.github.io/ | username, password/token, sender | candidate |
| FarazSMS | https://docs.farazsms.com/ | apiKey, sender | candidate |
| Ghasedak | https://ghasedak.me/ | apiKey, lineNumber | candidate |
| Amoot | https://portal.amootsms.com/documentation | token/account, sender | candidate |
| FaraPayamak | https://farapayamak.ir/ | account/auth, sender | candidate |
| Payamoon | https://www.payamoon.ir/api-webservice/sendsms | account/auth, sender | candidate |
| Panelchi | https://docs.panelchi.com/redoc/ | token, sender | candidate |
| MaxSMS | https://maxsms.co/webservice/ | account/auth, sender | candidate |
Candidate links carried from prior discussion, not current verified. Exact credentials/version, live access and overlap (resellers) must verify. IPPanel docs retrieved send webservice & pattern and token auth; no live test.
## Provider onboarding checklist
Pin authoritative docs and date/version; base URL trusted allowlist; record auth, sender, encoding, batch/status IDs, limits, errors, webhook verification, pattern/blacklist policy, price units. Public manifest no secrets; server validate required fields, mask stored values. Map accepted/rejected/indeterminate; timeout/parse failure indeterminate; no blind fallback. Per-recipient result correlation; provider ID string; never assume order. testConnection non-send probe when available, test-send separate approval/budget. Fixture contract tests; opt-in live consenting test number, cap spend; sanitized record.
