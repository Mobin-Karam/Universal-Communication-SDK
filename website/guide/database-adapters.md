---
title: Database adapters
description: Current SQLite support and storage portability boundaries.
---

# Database adapters

SQLite is the only durable runtime adapter currently implemented. The in-memory adapter supports tests and disposable examples; it is not safe for multiple processes or restarts.

The core depends on a transaction port rather than a concrete database. An alternative adapter must preserve tenant scope, atomic intent-plus-job creation, idempotency, lease fencing, and ambiguity handling. See the [storage design](/reference/03-Monorepo-and-Integration) and [reliability model](/reference/06-Data-and-Reliability). No PostgreSQL or MySQL compatibility claim has been verified.
