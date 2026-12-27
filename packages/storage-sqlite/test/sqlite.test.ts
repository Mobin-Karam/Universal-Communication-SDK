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
    db.prepare("INSERT INTO ucs_settings(tenant_id,enabled) VALUES(?,1)").run(
      tenant,
    );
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
test("persisted tenant and SDK switches block enqueue and dispatch", async () => {
  const f = fixture();
  try {
    const provider = mockProvider();
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
    });
    sdk.send(actor("a"), intent, "before-disable");
    f.db.prepare("UPDATE ucs_settings SET enabled=0 WHERE tenant_id='a'").run();
    assert.throws(
      () => sdk.send(actor("a"), intent, "after-disable"),
      (e: unknown) => e instanceof SdkError && e.code === "account_unavailable",
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
    assert.equal(provider.sent.length, 0);
    f.db.prepare("UPDATE ucs_settings SET enabled=1 WHERE tenant_id='a'").run();
    f.db.prepare("UPDATE ucs_tenants SET enabled=0 WHERE id='a'").run();
    assert.throws(
      () => sdk.send(actor("a"), intent, "tenant-disabled"),
      (e: unknown) => e instanceof SdkError && e.code === "account_unavailable",
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  } finally {
    f.close();
  }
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
test("SQLite scheduled jobs survive restart and cancellation remains tenant-scoped", async () => {
  const f = fixture();
  let db = f.db;
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  const provider = mockProvider();
  const scheduler = (tenantId: string) => ({
    tenantId,
    actorId: "admin",
    permissions: ["sms.send", "sms.schedule", "sms.history.read"],
  });
  const makeSdk = () =>
    createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      scheduleEnabled: () => true,
      maySend: () => true,
      now: () => new Date(time).toISOString(),
    });
  try {
    let sdk = makeSdk();
    const sendAt = "2026-01-01T00:05:00.000Z";
    const canceled = sdk.send(
      scheduler("a"),
      { ...intent, sendAt },
      "cancel-me",
    );
    const due = sdk.send(scheduler("a"), { ...intent, sendAt }, "deliver-me");
    assert.equal(
      (
        db
          .prepare(
            "SELECT due_at FROM ucs_queue WHERE tenant_id='a' AND recipient_id=?",
          )
          .get(due.id) as { due_at: string }
      ).due_at,
      sendAt,
    );
    assert.equal(
      (
        db
          .prepare(
            "SELECT send_at FROM ucs_messages WHERE tenant_id='a' AND id=?",
          )
          .get(due.id) as { send_at: string }
      ).send_at,
      sendAt,
    );
    db.close();
    db = new Database(f.path);
    sdk = makeSdk();
    assert.equal(await sdk.processOne({ tenantId: "a" }), null);
    assert.throws(() => sdk.cancel(scheduler("b"), canceled.id), /not_found/);
    assert.equal(sdk.cancel(scheduler("a"), canceled.id).status, "canceled");
    time += 300_000;
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    assert.equal(await sdk.processOne({ tenantId: "a" }), null);
    assert.equal(provider.sent.length, 1);
    assert.equal(
      sdk.history(scheduler("a")).find((row) => row.id === canceled.id)?.status,
      "canceled",
    );
    assert.equal(
      sdk.history(scheduler("a")).find((row) => row.id === due.id)?.sendAt,
      sendAt,
    );
    assert.throws(() => sdk.cancel(scheduler("a"), due.id), /cancel_conflict/);
    const leased = sdk.send(
      scheduler("a"),
      { ...intent, sendAt: "2026-01-01T00:10:00.000Z" },
      "lease-race",
    );
    time += 300_000;
    const store = sqliteStore(db);
    const claimed = store.transaction({ tenantId: "a" }, (tx) =>
      tx.claim(
        new Date(time).toISOString(),
        new Date(time + 30_000).toISOString(),
      ),
    );
    assert.equal(claimed?.messageId, leased.id);
    assert.throws(
      () => sdk.cancel(scheduler("a"), leased.id),
      /cancel_conflict/,
    );
    time += 31_000;
    assert.deepEqual(sdk.recover({ tenantId: "a" }), {
      requeued: 1,
      unknown: 0,
    });
    assert.equal(sdk.cancel(scheduler("a"), leased.id).status, "canceled");
    assert.equal(
      (
        db
          .prepare(
            "SELECT COUNT(*) AS count FROM ucs_audit_logs WHERE tenant_id='a' AND actor_id='admin' AND action='message.canceled'",
          )
          .get() as { count: number }
      ).count,
      2,
    );
  } finally {
    if (db.open) db.close();
    rmSync(dirname(f.path), { recursive: true, force: true });
  }
});
test("SQLite resumes only safe held jobs after restart and records the operator", async () => {
  const f = fixture();
  let db = f.db;
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let scheduleEnabled = true;
  const provider = mockProvider();
  const makeSdk = () =>
    createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      scheduleEnabled: () => scheduleEnabled,
      maySend: () => true,
      now: () => new Date(time).toISOString(),
    });
  const sender = {
    tenantId: "a",
    actorId: "sender",
    permissions: ["sms.send", "sms.schedule"],
  };
  const operator = {
    tenantId: "a",
    actorId: "operator",
    permissions: ["sms.queue.manage"],
  };
  try {
    let sdk = makeSdk();
    const held = sdk.send(
      sender,
      { ...intent, sendAt: "2026-01-01T00:05:00.000Z" },
      "resume-after-restart",
    );
    scheduleEnabled = false;
    time += 300_000;
    assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
    assert.equal(provider.sent.length, 0);
    db.close();
    db = new Database(f.path);
    sdk = makeSdk();
    assert.throws(() => sdk.resume(operator, held.id), /feature_disabled/);
    scheduleEnabled = true;
    assert.throws(
      () => sdk.resume({ ...operator, tenantId: "b" }, held.id),
      /not_found/,
    );
    db.prepare(
      "UPDATE ucs_provider_accounts SET active=0 WHERE tenant_id='a' AND id='mock'",
    ).run();
    assert.throws(() => sdk.resume(operator, held.id), /account_unavailable/);
    db.prepare(
      "UPDATE ucs_provider_accounts SET active=1 WHERE tenant_id='a' AND id='mock'",
    ).run();
    assert.equal(sdk.resume(operator, held.id).status, "queued");
    assert.equal(
      (
        db
          .prepare(
            "SELECT phase FROM ucs_queue WHERE tenant_id='a' AND recipient_id=?",
          )
          .get(held.id) as { phase: string }
      ).phase,
      "ready",
    );
    assert.equal(
      (
        db
          .prepare(
            "SELECT COUNT(*) AS count FROM ucs_audit_logs WHERE tenant_id='a' AND actor_id='operator' AND action='message.resumed' AND resource_id=?",
          )
          .get(held.id) as { count: number }
      ).count,
      1,
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    assert.equal(provider.sent.length, 1);
    const cancelHeld = sdk.send(
      sender,
      { ...intent, sendAt: "2026-01-01T00:06:00.000Z" },
      "cancel-held-sqlite",
    );
    scheduleEnabled = false;
    time += 60_000;
    assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
    assert.equal(sdk.cancel(sender, cancelHeld.id).status, "canceled");
    assert.equal(provider.sent.length, 1);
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
    assert.equal(
      store.transaction({ tenantId: "a" }, (tx) =>
        tx.resumeQueued(m.id, "operator"),
      ),
      false,
    );
    assert.equal(
      store.transaction({ tenantId: "a" }, (tx) => tx.cancel(m.id, "operator")),
      false,
    );
  } finally {
    f.close();
  }
});
test("SQLite persists retry due time, scopes claims, and dead letters exhausted work", async () => {
  const f = fixture();
  let db = f.db;
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let calls = 0;
  const provider = {
    async send() {
      calls++;
      return {
        kind: "rejected" as const,
        code: "rate_limit",
        confirmedNotAccepted: true as const,
        retryable: true,
      };
    },
  };
  const create = () =>
    createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => new Date(time).toISOString(),
      random: () => 0.5,
      retryMaxAttempts: 2,
    });
  try {
    let sdk = create();
    const message = sdk.send(actor("a"), intent, "retry");
    sdk.send(actor("b"), intent, "other");
    assert.equal(await sdk.processOne({ tenantId: "a" }), "retry_wait");
    assert.equal(await sdk.processOne({ tenantId: "a" }), null);
    assert.equal(sdk.history(actor("a"))[0]?.status, "retry_wait");
    assert.equal(sdk.history(actor("b"))[0]?.status, "queued");
    db.close();
    db = new Database(f.path);
    sdk = create();
    time += 5_000;
    assert.equal(await sdk.processOne({ tenantId: "a" }), "failed");
    assert.equal(await sdk.processOne({ tenantId: "a" }), null);
    assert.equal(calls, 2);
    assert.equal(sdk.history(actor("a"))[0]?.id, message.id);
    assert.equal(sdk.history(actor("b"))[0]?.status, "queued");
    const queue = db
      .prepare("SELECT phase FROM ucs_queue WHERE tenant_id='a'")
      .get() as { phase: string };
    assert.equal(queue.phase, "dead");
    const attempts = db
      .prepare(
        "SELECT outcome,error_code FROM ucs_attempts WHERE tenant_id='a' ORDER BY fence",
      )
      .all() as Array<{ outcome: string; error_code: string }>;
    assert.deepEqual(attempts, [
      { outcome: "rejected", error_code: "rate_limit" },
      { outcome: "rejected", error_code: "rate_limit" },
    ]);
  } finally {
    if (db.open) db.close();
    rmSync(dirname(f.path), { recursive: true, force: true });
  }
});
