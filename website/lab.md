---
title: Mock SMS lab
description: Explore the SDK send pipeline in a browser-only simulation with no network calls or credentials.
---

# Mock SMS lab

This browser-only simulation uses sample data. It does not call an SMS provider, create a database record, or prove delivery. Choose a provider outcome to see how the SDK should handle it.

<MockLab />

The actual alpha runtime uses a server-side provider adapter and durable SQLite queue. See [queue and scheduler](/guide/queue) and [current status](/status).
