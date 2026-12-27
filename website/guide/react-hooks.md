---
title: React hooks
description: Planned headless hooks and current server boundary.
---

# React hooks

No reusable React hooks package is released. The current HTTP handler is the integration boundary; a host React application can write its own data layer against it. A future hook must preserve tenant isolation through the host session and never expose provider credentials.

See the [API reference](/guide/api) and [frontend architecture](/reference/09-Frontend). Avoid treating the design-only `SmsClient` contract as a published implementation.
