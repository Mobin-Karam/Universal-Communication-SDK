---
title: Troubleshooting
description: Common local development and release errors.
---

# Troubleshooting

## `npm publish` fails at the repository root

The root is a private build workspace, not a package. Its guard intentionally rejects publication. The release target is the individual `@mobinkaram/ucs-*` packages after `corepack pnpm release:ready` passes.

## `submitted` appears without handset delivery

`submitted` means the provider or mock accepted the request. Delivery requires separate status evidence. In the demo, the mock provider cannot verify a handset.

## A message stays `unknown`

An ambiguous provider call is held to avoid a duplicate SMS. Investigate it through an authorized provider account before approving any fresh send.

## SQLite setup refuses a path

The demo requires new absolute database and backup paths. It refuses to overwrite an existing file. Follow the [Next.js guide](/guide/nextjs) and [SQLite guide](/guide/sqlite).
