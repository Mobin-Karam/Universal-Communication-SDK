---
title: Contributing
description: How to make reviewable changes to the alpha SDK.
---

# Contributing

Read [AGENTS.md](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/AGENTS.md), the [architecture](/reference/01-Master-Architecture), and [implementation status](/status) before changing behavior. Keep the core independent of frameworks and drivers; put provider fields behind evidence from official documentation. Use mock HTTP transports in CI and never make live SMS calls there.

Add a Changeset for publishable package changes. Update docs, feature manifest, OpenAPI, migration status, and tests when the contract changes. Run the repository's static and consumer checks before a review request.
