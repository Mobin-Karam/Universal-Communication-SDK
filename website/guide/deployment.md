---
title: Deployment
description: Separate static documentation hosting from the Node.js SMS worker and SQLite runtime.
---

# Deployment

This documentation site is static and can run on GitHub Pages. It does **not** run the SDK backend, SQLite, or an SMS worker. The [mock lab](/lab) executes only local browser state and performs zero network requests to a gateway.

A future live host needs a Node.js process, persistent SQLite volume, server-only credentials, a separately supervised worker, backup and restore checks, tenant and consent policies, logs that redact personal data, and an authorized provider test budget. Never migrate an existing production database from a web request.

The [Next.js + SQLite runbook](/reference/12-NextJS-SQLite-Runbook) is a deployment planning aid. The [release guide](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/RELEASE_GUIDE.md) records npm publication gates separately from this docs deployment.
