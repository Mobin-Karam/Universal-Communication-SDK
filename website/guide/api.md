---
title: API reference
description: Current authenticated HTTP endpoints and design-only OpenAPI surface.
---

# API reference

The alpha HTTP handler implements these operations under `/api/ucs/v1/sms/messages`:

| Method | Behavior | Permission |
|---|---|---|
| `POST` | Queue one immediate or scheduled text or stored-template SMS to one explicit phone | `sms.send`; `sms.schedule` for sendAt |
| `GET` | List a tenant's summary history with a cursor | `sms.history.read` |
| `DELETE /messages/{id}` | Cancel a queued message before dispatch, including a safe hold | `sms.schedule`; own actor or `sms.admin` |
| `POST /messages/{id}/resume` | Explicitly requeue a safely held item; never an `unknown` send | `sms.queue.manage` |

Writes require a host-authenticated actor and CSRF validation for cookie-based requests. `POST /messages` also requires a JSON body and `Idempotency-Key`. The host must derive tenant scope from its verified session; browser input cannot select a tenant. The response is `202` for a queued intent. The current handler rejects contact, pattern, bulk and selected account variants. `sendAt` must be canonical UTC with milliseconds, at most 365 days ahead, and enabled by the host.

The handler also implements `GET/POST /templates`, `GET /templates/{versionId}`, and `POST /templates/{versionId}/preview`. Creation needs `sms.templates.manage`; reads and previews allow that permission or `sms.send`. Template sends need `sms.send`. See [Text templates](/guide/templates) for the version and values contract.

```json
{
  "channel": "sms",
  "purpose": "transactional",
  "recipients": [{ "type": "phone", "phone": "09123456789" }],
  "content": { "kind": "text", "text": "Sample notification" }
}
```

The [OpenAPI document](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/schemas/openapi.json) describes a broader design target. It is **not** evidence that every operation is implemented. See the [API design reference](/reference/07-API).
