---
name: universal-communication-sdk
description: Design, integrate, implement or audit a modular SMS and communication SDK for TypeScript, Next.js, React and Node.js using hexagonal ports, storage and provider adapters, optional features, safe queues and tenant isolation; use when adding a provider, host integration, persistence layer, UI feature or deploying the module.
---
# Workflow
1. Read [AGENTS.md](AGENTS.md) and [architecture](docs/01-Master-Architecture.md). Inspect host stack and current schema, permissions and deployment without changing them.
2. Choose embedded/remote mode, storage/ORM, feature flags and compatible adapters per [catalog](docs/04-Feature-Catalog.md). Reject unsupported combinations and mark design vs implementation.
3. Read [contracts](contracts/src/index.ts), [data/reliability](docs/06-Data-and-Reliability.md), [security](docs/08-Security-and-Tenancy.md). Implement ports before wiring framework.
4. Add provider only after verifying official docs per [provider checklist](docs/05-Adapters-and-Providers.md). Use mock first, live only with explicit authorization.
5. Wire host auth/contacts/events and minimal routes per [Next.js runbook](docs/12-NextJS-SQLite-Runbook.md). Avoid rewriting host schema or UI.
6. Validate data migration, idempotency, crash ambiguity, tenant isolation, API and feature dependencies per [testing](docs/11-Testing-and-Roadmap.md). Never claim actual send/delivery without evidence.
7. Update traceability, report tests actually run and remaining risks. Keep CLI dry run and reversible install. This repository-local skill template is not installed globally.
