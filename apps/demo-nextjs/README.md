# Next.js + SQLite mock SMS example

This is a local integration example, not a production SMS application. It has a host-owned `demo_users`/`demo_sessions` schema beside the SDK's `ucs_*` tables, an App Router login and dashboard, an authenticated REST route, and a separate Node worker. The only provider is `@mobinkaram/ucs-provider-mock`; no SMS is sent externally.

## Run locally

1. Build the SDK packages from the repository root with `corepack pnpm build`.
2. Set the variables shown in `.env.example` in your shell. Choose a **new absolute** database path and a **new absolute** backup path in an existing directory. Use a unique local password and session secret. Keep them out of source control.
3. Run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run setup`. Setup refuses an existing database or backup file, creates host tables and a mock account, backs up the new database, then applies the SDK migration. It never migrates on a request path.
4. Run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run dev` and open the local URL. Sign in as `admin` with `UCS_DEMO_ADMIN_PASSWORD`.
5. In another terminal with the same environment, run `corepack pnpm --filter @mobinkaram/ucs-demo-nextjs run worker`. Queue a message in the UI and refresh history to see `submitted`. This means the mock accepted it, not that it was delivered.

`UCS_DEMO_COOKIE_SECURE=true` is required when serving over HTTPS. The default local HTTP setting leaves this flag false. The host owns session policy, rate limiting, backup retention, and process supervision. This example does not provide production credential storage or live provider configuration.

The authenticated API accepts optional canonical UTC `sendAt` for a one-time mock send and `DELETE /api/ucs/v1/sms/messages/{id}` to cancel a ready or safely held queued item. Both require `sms.schedule`; writes require the demo CSRF header. The composer exposes "Schedule once" using the browser's local time zone, and queued scheduled rows expose cancellation. The separate worker must be running to dispatch at or after the due time. A claimed item can no longer be canceled.

The API also mounts `POST /api/ucs/v1/sms/messages/{id}/resume` for a host operator with `sms.queue.manage`. It resumes only a safely held queued item, never an ambiguous send. The demo has no operator control to toggle the scheduler, so this path is for host integration rather than a demo UI flow.

The mock demo also mounts `/api/ucs/v1/sms/templates` for creating and listing plain-text template versions, `/{versionId}` for reading, and `/{versionId}/preview` for substitution previews. Send one explicit phone with `content.kind: "template"`, a stored `templateVersionId`, and exact `values`. The admin has `sms.templates.manage`; the demo enables templates in its server composition. These are API-only flows; there is no template editor or provider-approved pattern mapping.

From the repository root, `corepack pnpm test:nextjs-consumer` installs the built SDK tarballs into a fresh copy of this app, builds Next.js, creates a disposable SQLite database, and checks authentication, CSRF, idempotency, mock dispatch, and history through the running HTTP route.
