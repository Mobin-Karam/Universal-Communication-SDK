# Examples

The working [Next.js + SQLite mock app](../apps/demo-nextjs/README.md) is under `apps/demo-nextjs`. It uses host-owned users and sessions with the SDK's separate `ucs_*` tables and a separate mock worker. Additional provider and framework examples remain design targets.

## Architecture blueprints (illustrative)
[Next.js configuration](nextjs-sqlite.config.json) selects 8 feature flags as examples and mock-only provider, module disabled. [Mock manifest](provider.mock.manifest.json) describes intended test behavior, not implementation.
## Composition root blueprint
```ts
// Proposed host code, not a published package or runnable example.
import 'server-only';
const sdk = createCommunicationSDK({
  config: validatedConfig,
  storage: sqliteStorage(existingDb),
  auth: hostAuthAdapter,
  authorization: hostPermissionAdapter,
  tenants: hostTenantAdapter,
  contacts: hostContactsAdapter,
  consent: hostConsentAdapter,
  secrets: encryptedSecretStore,
  queue: sqliteQueue(existingDb),
  providers: [mockProviderFactory],
});
export const handle = createHttpHandler(sdk);
```
Next.js route: export const runtime = 'nodejs'; GET/POST delegate handle(request). UI receives HTTP client, never sdk object. For a Vite React app, same SDK runs in Node HTTP server, browser points client to permitted API origin. For another DB construct storage adapter that passes all contract invariants. No fake compatibility fallback.
## Host outbox example (conceptual)
Inside host financial transaction, persist payment + event {id: paymentId + ':paid:v1',type:'payment.success',tenantId,occurredAt,schemaVersion:1,payload:{memberId,amount}}. Do not emit before commit. Background dispatcher publishes until durable ACK; automation resolves phone and eligible template/consent. This works for school/commerce by replacing host event type. Avoid placing unnecessary sensitive fields in events.
