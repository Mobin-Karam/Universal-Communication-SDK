---
title: Getting started
description: Run the Universal Communication SDK with the mock provider before connecting a live SMS account.
---

# Getting started

The SDK is an alpha implementation. Start with its mock provider and a disposable SQLite database. The public npm packages are **not yet released**; these commands run from a source checkout.

## Run the verified local path

```bash
git clone https://github.com/Mobin-Karam/Universal-Communication-SDK.git
cd Universal-Communication-SDK
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm test
```

The [Next.js + SQLite example](/guide/nextjs) has host-owned login, a manual SMS composer, an authenticated HTTP route, and a separate worker. It sends through `@mobinkaram/ucs-provider-mock`; no message leaves the machine.

## Understand the result

1. The host resolves identity, tenant, permission, and consent.
2. The SDK stores a tenant-scoped intent and queue item using an idempotency key.
3. A worker claims the job with a lease and fencing token.
4. A provider adapter reports accepted, confirmed rejected, or unknown.
5. **Submitted means accepted by the provider, not delivered to a handset.**

Try the [browser-only mock lab](/lab), then read [the current implementation status](/status) before planning integration.
