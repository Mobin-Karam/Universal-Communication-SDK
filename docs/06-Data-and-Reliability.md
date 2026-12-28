# 06 — Data model and reliability
[[../README]]
[SQLite migration](../storage/sqlite/migrations/001_initial.sql). All tenant data keyed by tenant_id; composite references prevent cross-tenant references; queries still scoped. IDs opaque text; UTC timestamps ISO; amount integer+currency; JSON validated app-side. Migration checksum history; tenant registry mirrors trusted host IDs.
```mermaid
erDiagram
 UCS_TENANTS ||--o{ UCS_PROVIDER_ACCOUNTS : owns
 UCS_PROVIDER_ACCOUNTS ||--o{ UCS_MESSAGES : routes
 UCS_TEMPLATES ||--o{ UCS_TEMPLATE_VERSIONS : versions
 UCS_MESSAGES ||--o{ UCS_RECIPIENTS : targets
 UCS_RECIPIENTS ||--o{ UCS_ATTEMPTS : attempts
 UCS_RECIPIENTS ||--o{ UCS_QUEUE : dispatches
 UCS_RECIPIENTS ||--o{ UCS_DELIVERY_EVENTS : tracks
 UCS_AUTOMATIONS ||--o{ UCS_AUTOMATION_RUNS : executes
 UCS_CONTACTS ||--o{ UCS_GROUP_MEMBERS : joins
 UCS_GROUPS ||--o{ UCS_GROUP_MEMBERS : includes
```
```mermaid
sequenceDiagram
 participant H as Host transaction
 participant O as Host outbox
 participant A as SMS automation
 participant Q as Durable queue
 participant W as Worker
 participant P as Provider
 H->>O: INSERT event in same commit
 O->>A: replay stable eventId
 A->>Q: atomic run+intent+recipient+job
 W->>Q: claim lease + fence
 W->>Q: record dispatch attempt
 W->>P: HTTP outside DB transaction
 P-->>W: accepted/rejected/unknown
 W->>Q: fenced outcome commit
```
Shared DB may enlist outer tx through host port; separate DB cannot assume atomic cross-storage commit; dispatcher repeats until durable acknowledgement. Unique (tenant,eventId,ruleId) protege replay. Idempotency key scoped tenant; diff payload → conflict. Atomic recipient + queue creation; separate queue uses outbox to avoid dual write.
## Lease worker
1. Atomic conditional claim due job, increment fence, leaseUntil. SQLite BEGIN IMMEDIATE or atomic UPDATE RETURNING (verify version).
2. Recheck enabled/account/consent/schedule/quotas; hold if disabled, cancel suppressed. Commit dispatch marker and attempt before HTTP.
3. Timeout shorter than lease, renew while valid. HTTP outside DB transaction.
4. Definitive accept external ID+submitted; confirmed transient reject retries with bounded exponential backoff+jitter (default 5s initial/15min cap/5 attempts); exhausted work enters the queue dead-letter phase. A positive provider retry-after hint is honored within the cap. Permanent fail is terminal. Uncertain → unknown and held, never automatically retried. Expired lease with dispatch marker unknown, without marker requeue. Fence blocks stale writes, not external send. Exactly-once not guaranteed. The current runtime implements this confirmed-rejection retry path and a limited operator-supplied-ID reconciliation path; dead-letter review and automatic discovery of missing provider IDs are pending.
5. Poll supported delivery; verified webhook dedupe provider/event; unmatched quarantine. The current SQLite ledger can poll accepted IDs and persist terminal evidence. A host-verified `sms.reconcile` actor may supply a Mediana item ID to `reconcileUnknown`; the adapter checks that ID and recipient against provider status before the ledger records a submitted or terminal result and redacted audit event. The host must source the ID through an authorized provider account workflow. Host scheduling, live response validation, ID discovery, and a complete operator workflow remain open. Reconcile unknown before any operator-approved fresh send.
6. Dead-letter alerts, queue depth/oldest age; graceful shutdown stop claim, finish bounded tasks.
## SQLite specifics
Local persistent volume same host; foreign_keys=ON per connection, busy_timeout, WAL only supported topology (not multi-host network FS). One writer; bounded batch; no network in transaction. Backup via SQLite backup API; restore staging integrity_check/foreign_key_check and reconcile before sending. No migrate on request path. Scoped indexes; retention batch redaction with audit/idempotency window.
## Timezone
UTC instant + IANA zone and recurrence rule. Unique scheduleId+instant; explicit DST gap/fold policy; Persian calendar presentation only. Repeated Cron guarded by DB; missed run skip/coalesce/catch-up bounded. Cancel future occurrences.

The alpha runtime now accepts an optional canonical UTC `sendAt` up to 365 days ahead for a single text recipient. It stores the instant on the message and as the durable queue due time. `sms.schedule`, a host-provided scheduler feature switch, and ordinary send policy are required. The worker claims only due jobs; an own-message or admin cancellation changes a ready or safely held queued item to done. A `sms.queue.manage` operator can explicitly resume a safely held queued item after the scheduler and account are available and suppression policy allows it. An ambiguous `unknown` outcome cannot be resumed; it requires provider reconciliation. Recurring schedules and timezone rules remain design targets.

Plain-text template versions are tenant-scoped and written transactionally with a redacted audit record. Revision uses an expected current version and conflicts on stale writes. A queued message stores rendered text and source version ID; revising the catalog cannot change queued content. The catalog display name may change, while version text and variable names remain immutable. The host enables templates explicitly; a disabled template switch holds queued template work before provider dispatch and blocks resume until re-enabled. Provider-approved patterns and template-driven automation remain separate design targets.
