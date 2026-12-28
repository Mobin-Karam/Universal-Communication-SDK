---
title: Changelog
description: Release notes and publication status.
---

# Changelog

## Documentation preview

- Added a browser-only SDK configurator that resolves feature dependencies and labels planned modules. It generates a source integration plan without requesting credentials or sending network data.
- Added one-time scheduling and pre-claim cancellation controls to the mock Next.js demo. The separate worker remains required for dispatch.
- Added an explicit operator resume path for safely held queued jobs. Ambiguous sends still require reconciliation.
- Added tenant-scoped plain-text template versions, strict variable substitution, preview and single-recipient sends through the alpha HTTP/Next bridge.

There is no public npm release yet. The repository uses Changesets for proposed package versions and release notes; those entries are not proof of registry publication. Browse the [Changesets directory](https://github.com/Mobin-Karam/Universal-Communication-SDK/tree/main/.changeset) and [implementation status](/status) for the current alpha work.

The documentation site is published; the first public npm release remains gated on complete SDK behavior, provider verification, security review, final documentation review, and trusted publishing setup.
