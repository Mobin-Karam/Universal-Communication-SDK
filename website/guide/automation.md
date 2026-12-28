---
title: Automation
description: Planned event-driven SMS automation and transactional outbox rules.
---

# Automation

Application event registration, rule conditions, recipient resolution, recurring schedules, and transactional outbox processing are **not implemented** in the alpha runtime. Plain-text template versions and one-time schedules exist as separate operations; they are not yet wired to automation rules. The schema contains design tables, but schema presence alone does not activate a workflow.

The target design records a stable event ID in the host transaction, then processes the event outside the business transaction. Provider failure must not roll back a payment or other host operation. See the [reliability reference](/reference/06-Data-and-Reliability) and [feature catalog](/reference/04-Feature-Catalog).
