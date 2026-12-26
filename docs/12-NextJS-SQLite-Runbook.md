# 12 — Implementation guide: Next.js + SQLite
[[../README]]

A working mock-only integration is in [the Next.js demo](../apps/demo-nextjs/README.md). Its host tables, authenticated route, and separate worker provide an executable reference. It is not a production integration.
The demo's `next.config.ts` lists `better-sqlite3` and the SQLite SDK package in `serverExternalPackages`; the SQLite adapter embeds checked migration SQL in its server build so importing it does not read a source file during App Router compilation.
## Project inspection
1. Inspect package.json, App/Pages routes, auth permissions, DB connection/ORM, deployment Docker volume. Do not alter original DB yet.
2. Choose same DB with prefix ucs_ or separate DB. Bastak Fund context: keep existing financial operations intact; host event outbox same transaction as payment. Do not assume actual schema or driver.
3. Choose Node runtime (not Edge for native SQLite), host auth, local volume, worker in same host. Runflare deployment facts must be checked in actual account; no platform assumption.
4. Stage allocate backup, inspect with `sqliteMigrationStatus`, run `applySqliteMigration` on a staging clone after quiescing writers, test restore, install and default disabled/mock. Never run the migration from a request handler.
## Target host folders
```text
src/
  app/(dashboard)/sms/{page.tsx,compose/page.tsx,providers/page.tsx}
  app/api/ucs/[...path]/route.ts
  integrations/ucs/{server.ts,auth.ts,contacts.ts,events.ts,config.ts}
  modules/ucs/          # if vendoring before private npm publication
scripts/ucs-worker.ts
data/app.sqlite
```
Thin route exports runtime = "nodejs"; GET/POST/PATCH delegate common HTTP handler; dynamic private data, no public caching. Server composition root server-only; browser imports client and React package only. User adapter searches current tenant, maps IDs/phone; do not expose raw full users.
## Business event integration
Payment commit -> outbox stable event id = payment id + event type + version; no Provider HTTP in payment request. Worker reads event, matches enabled rule, resolve allowed variables, snapshots config, atomically records run + messages/jobs; audit errors without invalidating payment. If app unavailable worker resumes queue (no blind retry).
## Deployment checklist
[ ] existing volumes and uid permissions inspected
[ ] local persistent storage, one writer topology compatible
[ ] backup with trusted SQLite mechanism, integrity checks
[ ] env key stored outside DB; do not expose NEXT_PUBLIC_ secrets
[ ] migration applied once with lock
[ ] worker start/stop and cron heartbeat configured; no setInterval reliance on request handler
[ ] mock end-to-end and tenant check
[ ] approve live test separately, limited budget
[ ] queue, error, balance/retention alerts
[ ] rollback disable dispatch and reconcile; preserve DB/data
Single-host process worker may run separately from Next.js container only with valid shared local filesystem semantics; otherwise use durable remote storage/queue. Do not copy live SQLite without WAL-consistent backup.

## Current Node worker API

`@mobinkaram/ucs-node` exports `runWorker` and `sweepWorker`. Compose the SDK server-side with an existing, migrated SQLite connection and a provider; pass tenant IDs from a trusted server-side registry. A worker process can use this loop after the host has provisioned accounts and a durable database:

```ts
import { runWorker } from "@mobinkaram/ucs-node";

const stop = new AbortController();
process.once("SIGTERM", () => stop.abort());
process.once("SIGINT", () => stop.abort());
await runWorker({
  sdk: communication,
  tenants: () => trustedTenantRegistry.listEnabledIds(),
  signal: stop.signal,
  onError: ({ tenantId, operation }) =>
    console.error("SMS worker operation failed", { tenantId, operation }),
});
```

The callback must not print raw provider errors or message contents. The loop finishes the in-flight bounded provider call before exiting. `unknown` messages remain held for reconciliation; it does not retry them. The host must supervise this process and arrange persistent SQLite storage and backups.
## React SPA alternative
Mount HTTP client with authorized session/token from host; backend Next.js or Express standalone. CORS explicit origins, credential policy and CSRF. No provider keys in Vite env. Compose and history components can be imported individually once implemented.
