---
title: ORM adapters
description: How to assess ORM support without implying unverified compatibility.
---

# ORM adapters

No Prisma, Drizzle, TypeORM, or Sequelize adapter is shipped yet. A host may use an ORM for its own data, but the SDK's SQLite adapter uses `better-sqlite3` and its own migration boundary. Do not assume a host ORM makes queue transactions or leases portable.

A future ORM adapter must pass the same tenant, rollback, idempotency, concurrency, recovery, and migration tests as SQLite. The [architecture](/reference/01-Master-Architecture) explains the port boundary.
