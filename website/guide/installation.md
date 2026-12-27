---
title: Installation
description: Source installation, package boundaries, and release status for the Universal Communication SDK.
---

# Installation

Public npm installation is not available yet. The `@mobinkaram/ucs-*` manifests are private until the [release gates](/status) pass. Do not remove the root workspace's `private` flag or run `npm publish` from its root.

For source development, clone the repository and run:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm test
corepack pnpm validate:packages
```

## Package boundaries

| Package | Current role |
|---|---|
| `ucs-core` | Intent, policy, queue transaction port |
| `ucs-storage-sqlite` | Durable SQLite store and migration runner |
| `ucs-storage-memory` | Tests and disposable examples only |
| `ucs-provider-mock` | No-cost dispatch simulation |
| `ucs-provider-mediana` | Server-side documented API adapter; live behavior unverified |
| `ucs-node` | Long-running worker loop |
| `ucs-server-http` / `ucs-nextjs` | Authenticated HTTP boundary and Next.js wrapper |

See the [monorepo design](/reference/03-Monorepo-and-Integration) and [release guide](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/RELEASE_GUIDE.md).
