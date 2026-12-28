# Next actionable task

Implement the first durable **host-event ingestion and automation** slice. Relevant files: `packages/core/src/`, `packages/storage-sqlite/src/`, `packages/storage-memory/src/`, `storage/sqlite/migrations/`, `contracts/src/`, `docs/06-Data-and-Reliability.md`, and tests. Inspect the existing automation/outbox schema and queue contracts before edits.

Start with registered event types, stable event IDs, an atomic dedupe/intent path, explicit tenant/permission/feature gates, and tests for replay, cross-tenant scope, and rollback. Do not assume a transaction across HTTP or a separate host database; document the host-owned outbox boundary. Run targeted checks, then broader checks for cross-package/public changes. First verify GitHub CI/docs deployment for the template commit. Keep npm gated; no live Mediana access exists.
