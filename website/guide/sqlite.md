---
title: SQLite integration
description: Durable SMS queue storage, guarded migration, and host responsibilities.
---

# SQLite integration

The SQLite adapter provides tenant-scoped atomic enqueue, queue leases and fencing, restart recovery, bounded retry after confirmed nonacceptance, and a guarded migration runner. It requires a local persistent volume with a supported single-writer topology.

## Migration boundary

The host owns the database connection, backup path, migration preview, and restore plan. The runner requires explicit confirmation, creates a new backup, verifies it, and records the schema checksum. It must run outside a request handler. Never point the demo setup at an existing production database.

## Dispatch boundary

The worker performs provider HTTP outside SQLite transactions. When a provider result is ambiguous, the queue holds the item as `unknown`. A stale lease with a dispatch marker also becomes `unknown`; it is never blindly resent.

The [data model](/reference/06-Data-and-Reliability) and [Next.js runbook](/reference/12-NextJS-SQLite-Runbook) describe the schema and operational assumptions. The source migration is [viewable on GitHub](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/storage/sqlite/migrations/001_initial.sql).
