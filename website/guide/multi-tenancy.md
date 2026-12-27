---
title: Multi-tenancy
description: Tenant-scoped dispatch, storage, and permission boundaries.
---

# Multi-tenancy

Even a single-tenant host supplies an explicit tenant ID. The host resolves it from a verified session or service identity; a browser cannot choose another tenant. SQLite rows and queue operations are scoped by tenant, with composite foreign keys where applicable.

Cross-tenant authorization tests cover the alpha path, but a full tenant isolation review is still required before public production claims. The [security reference](/reference/08-Security-and-Tenancy) describes the intended model.
