---
title: Security
description: Trust boundaries, credentials, tenancy, and release evidence.
---

# Security

The host authenticates every request and derives tenant scope from its verified principal. Permission and consent checks run on the server. Provider keys stay outside browser bundles and logs; the SQLite account vault encrypts saved secrets with a host-supplied keyring.

A network timeout or ambiguous provider response is held as `unknown` and cannot be blindly retried. Cookie-based writes require CSRF validation. Source and temporary-database tests do not constitute a complete security review; that remains an npm release gate. Read the [security design](/reference/08-Security-and-Tenancy).
