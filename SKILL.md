---
name: universal-communication-sdk
description: Design, integrate, implement or audit a modular SMS and communication SDK for TypeScript, Next.js, React and Node.js using hexagonal ports, storage and provider adapters, optional features, safe queues and tenant isolation; use when adding a provider, host integration, persistence layer, UI feature or deploying the module.
---
# Workflow
1. Follow [AGENTS.md](AGENTS.md), then read `.agent/NEXT.md` and `.agent/STATE.md`. Inspect only the current task's code and tests. The full [architecture](docs/01-Master-Architecture.md), [catalog](docs/04-Feature-Catalog.md), [data rules](docs/06-Data-and-Reliability.md), and [security rules](docs/08-Security-and-Tenancy.md) are references to open when relevant.
2. Before host integration, inspect that host's actual runtime, auth, database, permissions, and deployment. Before adding a provider, verify its official documentation per the [provider checklist](docs/05-Adapters-and-Providers.md). Use mock tests first; live sending needs explicit authorization.
3. Validate affected behavior, including tenant isolation, errors, idempotency, and ambiguous outcomes. Update public contracts and documentation when they change. Record only checks actually run and update `.agent/STATE.md` and `.agent/NEXT.md`. Keep install dry runs reversible. This repository-local skill template is not installed globally.
