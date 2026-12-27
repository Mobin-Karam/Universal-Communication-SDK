---
title: Next.js integration
description: Use the mock-only Next.js and SQLite example with host-owned authentication and a separate SMS worker.
---

# Next.js integration

The repository includes a **mock-only** App Router example in [`apps/demo-nextjs`](https://github.com/Mobin-Karam/Universal-Communication-SDK/tree/main/apps/demo-nextjs). It uses host-owned users and sessions, the SDK route wrapper, and a separate Node worker. It is an executable reference, not a production host integration.

## Local sequence

1. Build SDK packages: `corepack pnpm build`.
2. Set the variables from [`.env.example`](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/apps/demo-nextjs/.env.example) in your shell. Choose new absolute database and backup paths. Keep passwords and session secrets outside source control.
3. Run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run setup`. It refuses an existing database or backup file and applies the migration after creating a backup.
4. Run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run dev`.
5. In another terminal, with the same environment, run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run worker`.
6. Sign in, queue a sample message, and refresh history. `submitted` means the mock accepted it.

For a clean consumer check, run `corepack pnpm test:nextjs-consumer`. It installs SDK tarballs into a fresh copy, builds Next.js, and exercises login, CSRF, idempotency, worker dispatch, and history using temporary SQLite.

The host must keep provider credentials on the server, supply permission and consent policy, supervise the worker, and control backups. The [runbook](/reference/12-NextJS-SQLite-Runbook) covers migration and deployment boundaries.

The mock demo permits a one-time `sendAt` through its authenticated API and supports `DELETE /messages/{id}` before worker claim. The composer exposes one-time scheduling in browser-local time and queued scheduled rows expose cancellation. The separate Node worker performs dispatch at or after the due time. Recurring scheduling is not implemented.

The API also mounts `POST /messages/{id}/resume` for an operator with `sms.queue.manage`. It accepts only a safely held queued item after the scheduler and account are available. The demo does not expose an operator switch for creating a held job; this route supports host integration.
