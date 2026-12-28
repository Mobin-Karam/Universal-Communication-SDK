---
title: Feature configuration
description: Feature dependencies, flags, and the current implementation boundary.
---

# Feature configuration

The feature manifest lists messaging, queue, scheduler, automation, contacts, templates, delivery, and other modules. It is an architecture contract, not proof that each module runs today. The alpha runtime has a manual text path, one-time scheduling with pre-dispatch cancellation, plain-text template versions, queue, mock provider, and history.

Backend authorization and tenant scope are mandatory regardless of UI visibility. A disabled feature must fail at the API boundary. See the [feature catalog](/reference/04-Feature-Catalog) and [manifest JSON](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/schemas/features.json).

The [browser configurator](/configurator) shows feature dependencies and the current alpha boundary. Its JSON output is a source integration plan, not an executable runtime configuration.
