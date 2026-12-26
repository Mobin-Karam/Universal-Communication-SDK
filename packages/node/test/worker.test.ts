import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { memoryStore } from "../../storage-memory/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { Database, sqliteStore } from "../../storage-sqlite/src/index.ts";
import { runWorker, sweepWorker } from "../src/index.ts";

const actor = (tenantId: string) => ({
  tenantId,
  actorId: "admin",
  permissions: ["sms.send", "sms.history.read"],
});
const intent = {
  phone: "09123456789",
  text: "Worker test",
  purpose: "transactional" as const,
};

test("worker sweep processes each trusted tenant once", async () => {
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  for (const tenantId of ["a", "b", "c"])
    sdk.send(actor(tenantId), intent, "same-key");
  const errors: unknown[] = [];
  assert.deepEqual(
    await sweepWorker({
      sdk,
      tenants: ["a", "a", "b"],
      onError: (event) => errors.push(event),
    }),
    { processed: 2, recovered: 0, unknown: 0, errors: 0 },
  );
  assert.equal(provider.sent.length, 2);
  assert.equal(sdk.history(actor("c"))[0]?.status, "queued");
  assert.deepEqual(errors, []);
});

test("worker dispatches a queued SQLite message after restart", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ucs-node-worker-"));
  const path = join(dir, "worker.sqlite");
  let db = new Database(path);
  try {
    db.exec(
      readFileSync(
        new URL(
          "../../../storage/sqlite/migrations/001_initial.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    db.prepare("INSERT INTO ucs_tenants(id,enabled) VALUES('a',1)").run();
    db.prepare(
      "INSERT INTO ucs_settings(tenant_id,enabled) VALUES('a',1)",
    ).run();
    db.prepare(
      "INSERT INTO ucs_provider_accounts(tenant_id,id,provider_id,label,public_config_json,active,webhook_ref) VALUES('a','mock','mock','Mock','{}',1,'a-mock')",
    ).run();
    const provider = mockProvider();
    const create = () =>
      createCommunicationSDK({
        store: sqliteStore(db),
        provider,
        accountId: "mock",
        enabled: () => true,
        maySend: () => true,
      });
    create().send(actor("a"), intent, "restart-key");
    db.close();
    db = new Database(path);
    const sdk = create();
    const result = await sweepWorker({
      sdk,
      tenants: ["a"],
      onError: () => assert.fail("unexpected worker error"),
    });
    assert.equal(result.processed, 1);
    assert.equal(sdk.history(actor("a"))[0]?.status, "submitted");
    assert.equal(provider.sent.length, 1);
  } finally {
    if (db.open) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("worker stops after an in-flight provider call settles", async () => {
  let started!: () => void;
  const called = new Promise<void>((resolve) => (started = resolve));
  let finish!: (value: { kind: "accepted"; id: string }) => void;
  const providerCall = new Promise<{ kind: "accepted"; id: string }>(
    (resolve) => (finish = resolve),
  );
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider: {
      send: () => {
        started();
        return providerCall;
      },
    },
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  sdk.send(actor("a"), intent, "k");
  const controller = new AbortController();
  const worker = runWorker({
    sdk,
    tenants: () => ["a"],
    signal: controller.signal,
    onError: () => assert.fail("unexpected worker error"),
    idleMs: 1,
  });
  await called;
  controller.abort();
  finish({ kind: "accepted", id: "mock-1" });
  await worker;
  assert.equal(sdk.history(actor("a"))[0]?.status, "submitted");
});

test("recovery errors stay within their tenant sweep", async () => {
  const errors: string[] = [];
  const processed: string[] = [];
  const result = await sweepWorker({
    sdk: {
      recover: ({ tenantId }) => {
        if (tenantId === "a") throw new Error("database_locked");
        return { requeued: 0, unknown: 0 };
      },
      processOne: async ({ tenantId }) => {
        processed.push(tenantId);
        return "submitted";
      },
    },
    tenants: ["a", "b"],
    onError: ({ tenantId, operation }) =>
      errors.push(`${tenantId}:${operation}`),
  });
  assert.deepEqual(processed, ["b"]);
  assert.deepEqual(errors, ["a:recover"]);
  assert.deepEqual(result, {
    processed: 1,
    recovered: 0,
    unknown: 0,
    errors: 1,
  });
});

test("invalid tenant lists fail before dispatch", async () => {
  let calls = 0;
  await assert.rejects(
    sweepWorker({
      sdk: {
        recover: () => {
          calls++;
          return { requeued: 0, unknown: 0 };
        },
        processOne: async () => null,
      },
      tenants: ["a", " "],
      onError: () => assert.fail("unexpected worker error"),
    }),
    /invalid_tenant/,
  );
  assert.equal(calls, 0);
});
