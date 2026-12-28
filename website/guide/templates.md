---
title: Text templates
description: Current alpha plain-text template version and send API.
---

# Text templates

The alpha runtime stores tenant-scoped plain-text versions with `{{name}}` substitutions. A host must enable `templatesEnabled` when creating the SDK. It must also enable the tenant and SDK settings in SQLite. `sms.templates.manage` creates versions; `sms.send` can read, preview, and send them. Host authentication, CSRF verification on writes, and the normal send/consent checks still apply.

`POST /api/ucs/v1/sms/templates` creates version 1 with `expectedVersion: null`. For later versions, pass the current positive version number. A stale version returns 409. `GET /templates?limit=25` lists the latest version per template (maximum 100), `GET /templates/{versionId}` reads a specific version, and `POST /templates/{versionId}/preview` accepts `{ "values": { "name": "Sara" } }`.

```json
{
  "templateId": "welcome",
  "name": "Welcome",
  "content": "Hi {{name}}",
  "expectedVersion": null
}
```

Send through `POST /messages` with the usual `Idempotency-Key`:

```json
{
  "channel": "sms",
  "purpose": "transactional",
  "recipients": [{ "type": "phone", "phone": "09123456789" }],
  "content": {
    "kind": "template",
    "templateVersionId": "<stored version UUID>",
    "values": { "name": "Sara" }
  }
}
```

Variable keys must match the stored version exactly, with no extras or missing values. Tokens allow letters, digits, and underscores and start with a letter. Expressions, property access, triple braces, and executable syntax are rejected. Content, values, and rendered text are bounded; rendered text must be nonempty. The queued message keeps the rendered text and version ID, so a later revision does not alter it. The catalog name is a mutable label; version text and variable names are immutable. Reusing an idempotency key for a different version conflicts.

This is plain-text substitution. Provider-approved patterns, template management UI, automation, and bulk use remain future work. The Next.js demo exposes these API routes with the mock provider; it has no template editor yet.
