---
title: API reference
description: Current authenticated HTTP endpoints and design-only OpenAPI surface.
---

# API reference

The alpha HTTP handler implements two operations at `/api/ucs/v1/sms/messages`:

| Method | Behavior | Permission |
|---|---|---|
| `POST` | Queue one immediate text SMS to one explicit phone | `sms.send` |
| `GET` | List a tenant's summary history with a cursor | `sms.history.read` |

`POST` requires a host-authenticated actor, CSRF validation for cookie-based requests, a JSON body, and `Idempotency-Key`. The host must derive tenant scope from its verified session; browser input cannot select a tenant. The response is `202` for a queued intent. The current handler rejects contact, pattern, bulk, selected account, and `sendAt` variants.

```json
{
  "channel": "sms",
  "purpose": "transactional",
  "recipients": [{ "type": "phone", "phone": "09123456789" }],
  "content": { "kind": "text", "text": "Sample notification" }
}
```

The [OpenAPI document](https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/schemas/openapi.json) describes a broader design target. It is **not** evidence that every operation is implemented. See the [API design reference](/reference/07-API).
