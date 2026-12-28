# Context

Universal Communication SDK is an alpha, tenant-scoped SMS SDK and architecture reference. The goal includes a reusable TypeScript/Node/Next.js/React product, SQLite and provider adapters, mock-safe examples, and eventual public `@mobinkaram/ucs-*` packages. The full requirements are in the supplied master prompt; `README.md` and `docs/` retain the architecture.

The pnpm monorepo uses strict TypeScript. `packages/core` owns SMS policy and queue orchestration; storage, provider, HTTP, Next.js, and Node worker packages adapt its ports. The root `contracts/` and `schemas/` are design contracts that may describe planned behavior. `apps/demo-nextjs` owns its users, sessions, and mock setup. `website/` is the published VitePress documentation site.

Host identity, tenant, permission, feature switches, consent, secrets, database lifecycle, worker supervision, and live provider authorization remain host responsibilities. SQLite migrations are explicit; no request-path migration. Mock provider and temporary databases are the default tests. The queue holds ambiguous sends for reconciliation. See `RELEASE_GUIDE.md` for publication gates and `.agent/MAP.md` for focused entry points.
