---
title: CLI
description: Current command-line workflow and planned SDK CLI.
---

# CLI

A dedicated `ucs` installation and operations CLI is planned. The source workspace currently provides pnpm scripts for build, test, design validation, tarball checks, and release gates.

```bash
corepack pnpm build
corepack pnpm test
corepack pnpm validate:design
corepack pnpm validate:packages
corepack pnpm release:ready
```

`release:ready` reports unmet gates; it does not publish. Read the [configuration design](/reference/10-CLI-and-Configuration) and [release guide](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/RELEASE_GUIDE.md).
