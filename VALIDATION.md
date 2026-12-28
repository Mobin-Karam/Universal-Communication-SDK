# Validation report — 2026-12-26

## 2026-12-28 template slice

Current worktree: 59/59 unit and temporary SQLite integration tests passed. `format:check`, `lint`, `typecheck`, `validate:design`, `docs:build`, `build`, `validate:packages` (11 tarballs), `test:consumer`, `test:nextjs-consumer` (including template preview and mock dispatch), `changeset status`, and production dependency audit passed. `release:ready` correctly failed on `sdkComplete`, `securityReview`, `providerVerification`, and `npmTrustedPublisherConfigured`. These checks do not prove live Mediana behavior, an existing host integration, browser accessibility, or production readiness.

## Confirmed locally

- `corepack pnpm format:check`, `lint`, and `typecheck`: passed with TypeScript 5.9.3 on Node 22.22.1.
- `corepack pnpm test`: 38 focused unit, HTTP, worker, provider-adapter, and temporary SQLite integration tests passed. Cases include tenant separation, idempotency, rollback, restart persistence, confirmed rejection retry/dead-letter handling, provider timeout, ambiguous dispatch recovery, Kavenegar, SMS.ir, IPPanel Edge and Mediana request and error mapping with injected transports, worker sweeps, backup-before-migration, checksum, and untracked-schema rejection.
- `corepack pnpm validate:design`: passed the 20-feature DAG/config, local OpenAPI references, 26 SQL tables, foreign keys, tenant/idempotency constraints, and Obsidian links. The validator excludes installed dependencies from wiki-link checks.
- `corepack pnpm build`: eleven alpha ESM/declaration packages built serially after parallel declaration builds intermittently read another package's cleaning `dist` directory.
- `corepack pnpm validate:packages`: eleven tarballs contain only approved build artifacts, metadata, MIT licenses, provider READMEs, and the canonical initial SQL in the SQLite package; workspace dependencies resolve to versioned dependencies.
- `corepack pnpm test:consumer`: a clean temporary consumer installed all eleven local tarballs, exercised imports, a worker sweep and a mock flow, and typechecked declarations.
- `corepack pnpm test:nextjs-consumer`: a fresh Next.js 16.5.3 app installed the packed SDK, built, started with temporary SQLite, rendered login/dashboard HTML, authenticated through the login Server Action, rejected unauthenticated/invalid-CSRF/cross-origin requests, verified idempotent enqueue, processed with the mock worker, and rendered submitted history. The client static assets did not contain the generated demo password or session secret.
- `corepack pnpm audit --prod --audit-level high`: no known production dependency vulnerabilities reported at test time.
- `corepack pnpm changeset status`: recognizes the alpha package changes, including Kavenegar, SMS.ir, IPPanel Edge and Mediana.
- `corepack pnpm release:ready`: intentionally failed because product, security, provider, documentation, and trusted publisher gates are incomplete.
- GitHub API: `npm-release` exists with `Mobin-Karam` as required reviewer and a `main` deployment branch policy (verified 2026-12-26). No release workflow was dispatched.

## Not verified

- No integration into an existing user application, host database migration or restore, deployed worker service, live external provider, authorized live SMS, deployment, documentation website, npm publication or GitHub release was tested. Kavenegar, SMS.ir, IPPanel Edge and Mediana adapters were tested only against mocked HTTP responses based on official documentation. The browser access host was unavailable, so the example was not visually inspected and keyboard interaction was not exercised.
- The local package test is not a compatibility matrix for Node, Next.js, ORMs, databases, or browser builds.
- A source and package allowlist check is not a full secret scan or security audit. The SQLite message body is still stored in plaintext. Account credential rotation, quotas, consent persistence, outbox, unknown-result reconciliation and delivery tracking remain incomplete. Only confirmed nonacceptance has bounded retry.
- The OpenAPI starter describes endpoints and request variants beyond the alpha HTTP implementation. See [implementation status](IMPLEMENTATION_STATUS.md).
