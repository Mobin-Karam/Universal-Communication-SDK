import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCommunicationSDK, SdkError } from "../../core/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { Database, sqliteStore } from "../src/index.ts";

const migration = readFileSync(
  fileURLToPath(
    new URL(
      "../../../storage/sqlite/migrations/001_initial.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ucs-sqlite-"));
  const path = join(dir, "test.sqlite");
  const db = new Database(path);
  db.exec(migration);
  for (const tenant of ["a", "b"]) {
    db.prepare("INSERT INTO ucs_tenants(id,enabled) VALUES(?,1)").run(tenant);
    db.prepare(
      "INSERT INTO ucs_provider_accounts(tenant_id,id,provider_id,label,public_config_json,active,webhook_ref) VALUES(?,'mock','mock','Mock','{}',1,?)",
    ).run(tenant, `${tenant}-mock`);
  }
  return {
    db,
    path,
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
const actor = (tenantId: string) => ({
  tenantId,
  actorId: "admin",
  permissions: ["sms.send", "sms.history.read"],
});
const intent = {
  phone: "09123456789",
  text: "Hello",
  purpose: "transactional" as const,
};
test("SQLite enqueue, restart, tenant isolation and idempotency", async () => {
  const f = fixture();
  let db = f.db;
  try {
    const provider = mockProvider();
    let sdk = createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
    });
    const a = sdk.send(actor("a"), intent, "same-key");
    assert.equal(sdk.send(actor("a"), intent, "same-key").id, a.id);
    assert.notEqual(sdk.send(actor("b"), intent, "same-key").id, a.id);
    db.prepare(
      "UPDATE ucs_provider_accounts SET active=0 WHERE tenant_id='b' AND id='mock'",
    ).run();
    assert.throws(
      () => sdk.send(actor("b"), intent, "new-key"),
      (e: unknown) => e instanceof SdkError && e.code === "account_unavailable",
    );
    db.prepare(
      "UPDATE ucs_provider_accounts SET active=1 WHERE tenant_id='b' AND id='mock'",
    ).run();
    assert.throws(
      () => sdk.send(actor("a"), { ...intent, text: "Different" }, "same-key"),
      (e: unknown) =>
        e instanceof SdkError && e.code === "idempotency_conflict",
    );
    assert.equal(sdk.history(actor("b")).length, 1);
    db.close();
    db = new Database(f.path);
    sdk = createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
    });
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    assert.equal(sdk.history(actor("a"))[0]?.status, "submitted");
    assert.equal(sdk.history(actor("b"))[0]?.status, "queued");
  } finally {
    if (db.open) db.close();
    rmSync(dirname(f.path), { recursive: true, force: true });
  }
});
test("SQLite rolls back failed insert and recovers ambiguous dispatch as unknown", () => {
  const f = fixture();
  try {
    const store = sqliteStore(f.db);
    assert.throws(() =>
      store.transaction({ tenantId: "a" }, () => {
        const sdk = createCommunicationSDK({
          store,
          provider: mockProvider(),
          accountId: "mock",
          enabled: () => true,
          maySend: () => true,
        });
        sdk.send(actor("a"), intent, "rollback");
        throw new Error("abort");
      }),
    );
    assert.equal(
      store.transaction({ tenantId: "a" }, (tx) => tx.byKey("rollback")),
      null,
    );
    const sdk = createCommunicationSDK({
      store,
      provider: mockProvider(),
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => "2026-01-01T00:00:00.000Z",
    });
    const m = sdk.send(actor("a"), intent, "k");
    const job = store.transaction({ tenantId: "a" }, (tx) =>
      tx.claim("2026-01-01T00:00:00.000Z", "2026-01-01T00:00:01.000Z"),
    )!;
    store.transaction({ tenantId: "a" }, (tx) =>
      tx.markDispatch(job.id, job.fence, {
        tenantId: "a",
        id: "attempt",
        messageId: m.id,
        fence: job.fence,
        startedAt: "2026-01-01T00:00:00.000Z",
      }),
    );
    assert.deepEqual(
      store.transaction({ tenantId: "a" }, (tx) =>
        tx.recover("2026-01-01T00:00:02.000Z"),
      ),
      { requeued: 0, unknown: 1 },
    );
    assert.equal(sdk.history(actor("a"))[0]?.status, "unknown");
  } finally {
    f.close();
  }
});
