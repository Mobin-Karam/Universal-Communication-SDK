# 08 — Security & Multi-Tenancy
[[../README]]
## Trust boundaries
Browser untrusted; Backend verifies identity, tenant, permission, ownership, feature and quota every request. Worker service principal least privilege; webhook untrusted until verified; external Provider handles only minimum required phone/content. Never send host session/secret to Provider.
| Threat | Mitigation / acceptance test |
|---|---|
| IDOR/cross tenant | trusted tenant scope; composite foreign keys; test same IDs across two tenants |
| credential disclosure | server-only exports, write-only fields, secret ref, AEAD/key version; scan browser bundles and logs |
| SSRF | registered fixed TLS hosts/ports, redirect deny, prevent internal IP/DNS rebinding, bounded response |
| CSRF/XSS | origin & CSRF on cookie writes; escaping template previews; no HTML interpolation |
| replay | idempotency, webhook timestamp/nonce where supported, durable unique receipt |
| unauthorized bulk/abuse | consent/opt-out, per-user/tenant/account limit, batch caps, budget, approval, audit |
| compromised plugin | trusted pinned dependencies, review; no untrusted in-process JS |
| data exfil via reports | export permission, scope/mask, expiring download, CSV formula neutralization |
| stale worker | lease fence, dispatch marker, unknown reconciliation |
| account takeover | host MFA for high-impact admin; revoke sessions and rotate key |
## Encryption
AEAD e.g. AES-256-GCM, random nonce unique per key; AAD tenant/account/field/version; tag verify on decrypt; master key outside DB (env or KMS), rotation supports previous key version until rewrap. Backups remain sensitive; protect volume and secret recovery separately. Do not log URLs containing provider keys. Secret API accepts input/update, response only configured/masked. Mask phones in logs; content retention configurable, avoid storing OTP/plain sensitive financial details (prefer template records and minimized metadata); encrypted body at rest as policy. Audit append-only through API, export protected; SQLite not tamper-proof against DB admin.

The alpha SQLite account vault implements AES-256-GCM for provider credential fields with a fresh 96-bit nonce and AAD binding tenant, account, field and key version. Hosts must load a 32-byte keyring outside SQLite and keep prior versions available until each account is rewrapped. `loadActive` is a trusted server/worker method that returns plaintext credentials in process memory; never expose its result through an HTTP response or log. Account management requires a host-verified actor with `sms.accounts.manage`. These source and temporary-database tests do not constitute a completed security review.
## Tenancy
Single-tenant still explicit tenant ID (default assigned by host, not from client). Multi-tenant row-level default; dedicated DB/schema possible through scoped resolver with no fallback to wrong tenant. All repositories receive scope. Tenant lookup from verified principal or service mapping, permission ABAC by resource. Cross-tenant admin requires explicit tenant delegation and audit. Webhook accountRef globally unique → trusted account lookup; never trust user-supplied tenant. Queue fairness by tenant quotas, campaign budgets, billing isolated. Disable tenant pause dispatch; uninstall/export/delete approved according to retention. No opt-out bypass merely because line is service-capable.
## RBAC sample
owner: sms.admin plus explicit manage and sms.reconcile; operator: sms.view,sms.send,sms.history.read; approver: sms.campaign.approve; auditor: sms.audit.read,sms.history.read; service: sms.jobs.process,sms.events.ingest. Deny by default. Permission UI not security enforcement. The host must grant `sms.reconcile` only to a reviewed operator, verify identity and tenant scope server-side, and source a candidate item ID through an authorized provider account. `resolveUnknown` is a privileged ledger write; expose the `reconcileUnknown` verification flow instead of a direct public route. A matching provider status and recipient are required before changing a held send.
## Incident runbook
Disable dispatch; rotate compromised provider secret + revoke tokens; preserve sanitized audit; identify impacted tenant and pending messages; reconcile unknown before resume; notify authorized owner and follow applicable law. Restore backups in staging and test no wrong tenant/account. No actual legal compliance is certified by this design.
