# Implementation status — 2026-12-26

This repository is an alpha implementation and design reference. It is not ready for production SMS or public NPM distribution.

| Phase | Status | Evidence | Remaining gate |
|---|---|---|---|
| 1. Foundation | In progress | pnpm workspace; strict TypeScript; feature dependency registry; in-memory store; mock provider; tests | Stable package builds, unified contracts, complete feature registration |
| 2. First functional stack | In progress | SQLite atomic manual enqueue, queue claim/fence/recovery, mock dispatch, history; HTTP/Next.js bridge; Node worker sweep and graceful loop tested after SQLite restart | Host integration, account/secrets, outbox, retry, deployed worker service, install test |
| 3. Provider integrations | Not started | No current official API verification or live credentials | Verify each adapter separately |
| 4. Complete SMS features | Not started | Design only | Templates, automation, scheduling, bulk, consent persistence, UI |
| 5. Reusable SDK | Not started | Only thin HTTP/Next bridge exists | Client, React, standalone server, CLI |
| 6. Quality/security | In progress | Focused tenant, idempotency, rollback, ambiguity, auth/CSRF tests | Threat review, concurrency/chaos, coverage, accessibility |
| 7. Docs/distribution | In progress | Seven alpha ESM/declaration packages build; tarball and clean consumer checks pass; MIT license, Changesets and gated GitHub Actions exist | Docs site, complete examples, final release review |
| 8. Publication | Not started | Owner confirmed `@mobinkaram` scope and MIT license; public Git remote and reviewer-gated `npm-release` environment exist | Full release gates, npm trusted publisher, and verified deployment |

## Current runtime boundary

`createCommunicationSDK` implements one immediate text SMS intent to one explicit phone using an injected store, provider, feature switch and consent policy. It does not configure accounts or send to a real provider. A caller must provision an account in the starter SQLite schema before enqueue. The adapter never applies migrations automatically. `createHttpHandler` exposes only `GET/POST /messages` and requires host authentication plus CSRF validation for POST. The Next.js wrapper returns route handlers for a Node.js App Router route; it has not been installed into a host application.

The HTTP request supports the `SendRequest` shape only for one `{type:"phone"}` recipient with `{kind:"text"}` content and immediate dispatch. Contact, pattern, multiple recipients, account selection and `sendAt` are rejected. `submitted` means the mock provider accepted the request, not that an SMS was delivered. Ambiguous outcomes are held as `unknown`; retry and reconciliation are not implemented. The in-memory store is test only and is not safe for concurrent processes.

`@mobinkaram/ucs-node` supplies `sweepWorker` and `runWorker` for an explicitly trusted tenant list. It recovers expired leases, processes at most one due job per tenant per sweep, and waits for an in-flight call before shutdown. The host still owns process supervision, tenant discovery, the database lifecycle, and provider configuration. No standalone server or deployed worker service exists yet.

## Commands run

`corepack pnpm install`, `corepack pnpm format:check`, `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm validate:design`, `corepack pnpm build`, `corepack pnpm validate:packages`, `corepack pnpm test:consumer`, and `corepack pnpm audit --prod --audit-level high`. The clean consumer check installs local tarballs and verifies ESM imports and TypeScript declarations. Current tests use only temporary SQLite files and the mock provider. No live SMS, host database migration, deployment or publication occurred.
