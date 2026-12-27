---
title: Queue and scheduler
description: Durable queue behavior, ambiguity handling, and scheduler status.
---

# Queue and scheduler

The SQLite queue atomically stores a message and job, claims a lease with a fencing token, and recovers after restart. Confirmed transient nonacceptance uses bounded retry; ambiguous sends remain held as `unknown`. A `submitted` item is provider-accepted, not handset-delivered.

One-time scheduled dispatch and cancellation before the worker claims a job are implemented behind `sms.schedule` and a host feature switch. If that switch is disabled before dispatch, the worker holds the due job without calling the provider. A `sms.queue.manage` operator can explicitly resume a safely held queued item after the switch and account are available; an ambiguous `unknown` result cannot be resumed. Automatic resumption, recurring schedules, broader queue administration, and host scheduler UI remain open. Do not rely on a Next.js request lifetime or a browser timer to dispatch SMS. The [data and reliability reference](/reference/06-Data-and-Reliability) describes the intended full scheduler.
