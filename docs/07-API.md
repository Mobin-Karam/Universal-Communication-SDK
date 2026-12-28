# 07 — API-first contract
[[../README]]
Prefix /api/ucs/v1/sms. Server session or scoped service token; tenant derived server-side. Writes authorization, validation, feature, quota, CSRF cookie auth. Cursor createdAt/id, limit 25 max 100. ISO UTC. Envelope {data,requestId} or {error:{code,message,details?},requestId}; sanitize errors.
| Method | path relative prefix | permission |
|---|---|---|
| GET | /capabilities | sms.view |
| GET/PATCH | /settings | sms.view / sms.settings.manage |
| GET | /providers | sms.providers.read |
| POST | /accounts | sms.providers.manage + sms.credentials.manage |
| PATCH/DELETE | /accounts/:id | manage; drain |
| POST | /accounts/:id/test | sms.providers.manage; no-send |
| POST | /accounts/:id/test-send | sms.send + manage |
| POST | /accounts/:id/activate | sms.providers.manage |
| GET | /accounts/:id/balance | sms.providers.read |
| POST | /messages/preview | sms.send |
| POST | /messages | sms.send; Idempotency-Key; sms.schedule and enabled scheduler for sendAt |
| GET | /templates | sms.templates.manage or sms.send; latest versions, limit 1–100 |
| POST | /templates | sms.templates.manage; create/revise with expectedVersion; CSRF |
| GET | /templates/:versionId | sms.templates.manage or sms.send; scoped version |
| POST | /templates/:versionId/preview | sms.templates.manage or sms.send; exact variable values; CSRF |
| DELETE | /messages/:id | sms.schedule; own ready or safely held queued message or sms.admin; CSRF |
| POST | /messages/:id/resume | sms.queue.manage; safely held queued message only; CSRF |
| POST | /messages/bulk | sms.bulk |
| GET | /messages | sms.history.read |
| GET | /messages/:id | sms.history.read |
| POST | /messages/:id/cancel | planned queue administration; not the alpha cancellation route |
| POST | /recipients/:id/reconcile | sms.queue.manage |
| POST | /recipients/:id/resend | sms.send; new key |
| GET/POST/PATCH | /contacts,/groups | sms.contacts.manage |
| GET/POST/PATCH | /automations | sms.automation.manage |
| GET/POST/PATCH | /schedules | sms.schedule |
| GET/POST/PATCH | /campaigns | sms.campaign.manage |
| GET | /queue | sms.queue.manage |
| GET | /inbox | sms.inbox.read |
| GET | /analytics | sms.analytics.read |
| GET | /audit | sms.audit.read |
| POST | /webhooks/:accountRef | provider verification |
| POST | /internal/jobs/process | service auth |
| POST | /internal/events | service auth |
202 queued response {data:{messageId:"msg_123",status:"queued"},requestId:"req_123"} not delivery. Idempotency-Key stable logical intent; conflicting canonical hash 409. 400 malformed,401 missing auth,403 permission,404 scoped missing,409 conflict/disabled,422 validation,429 quota,503 unavailable. Retry-After known throttle.

The alpha handler accepts one explicit phone, text or stored plain-text template content, and optional `sendAt` in canonical UTC `YYYY-MM-DDTHH:mm:ss.sssZ` form, at most 365 days ahead. The host must explicitly enable scheduling; the durable queue waits until due. `DELETE /messages/:id` cancels a queued item before dispatch, even when it is safely held, and requires `sms.schedule`, own-message scope (or `sms.admin`), and CSRF. `POST /messages/:id/resume` requires `sms.queue.manage` and CSRF. It requeues only a held item that is still `queued` with no dispatch in progress, after feature, account, and suppression checks; `unknown` outcomes remain held for reconciliation. Template creation needs `expectedVersion: null` for a new ID and the current positive version for a revision. Exact named values are rendered once, then text and version ID are snapshotted. A stale revision returns 409. Recurrence, bulk, provider patterns and account selection remain planned.
Webhook opaque accountRef lookup trusted mapping; verify raw bytes before parse, limit body, replay dedupe. Without verifiable signature/token use polling or quarantine. Acknowledge only after durable event. [OpenAPI starter](../schemas/openapi.json) covers critical endpoints; rest planned.
