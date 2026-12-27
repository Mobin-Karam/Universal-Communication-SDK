import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { pollDelivery, reconcileUnknown } from "../../node/src/index.ts";
import { medianaProvider } from "../../provider-mediana/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { Database, sqliteDeliveryLedger, sqliteStore } from "../src/index.ts";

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
  const dir = mkdtempSync(join(tmpdir(), "ucs-delivery-"));
  const db = new Database(join(dir, "test.sqlite"));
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
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
const at = "2026-01-01T00:00:00.000Z";
const later = new Date(Date.now() + 300_000).toISOString();
const beforeLater = new Date(Date.parse(later) - 1).toISOString();

test("delivery ledger records terminal evidence once and cannot cross tenants", async () => {
  const f = fixture();
  try {
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider: mockProvider(),
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => at,
    });
    for (const tenantId of ["a", "b"]) {
      sdk.send(
        { tenantId, actorId: "sender", permissions: ["sms.send"] },
        { phone: "09123456789", text: "hello", purpose: "transactional" },
        "key",
      );
      assert.equal(await sdk.processOne({ tenantId }), "submitted");
    }
    const ledger = sqliteDeliveryLedger(f.db);
    assert.equal(ledger.due("a", later, 10).length, 1);
    const candidate = ledger.due("a", later, 10)[0]!;
    assert.equal(ledger.due("b", later, 10).length, 1);
    assert.equal(
      ledger.apply({
        ...candidate,
        tenantId: "b",
        status: "delivered",
        observedAt: later,
      }),
      false,
    );
    assert.equal(
      ledger.apply({
        ...candidate,
        providerMessageId: "wrong",
        status: "delivered",
        observedAt: later,
      }),
      false,
    );
    assert.equal(
      ledger.apply({
        ...candidate,
        phone: "+989999999999",
        status: "delivered",
        observedAt: later,
      }),
      false,
    );
    assert.equal(
      ledger.apply({
        ...candidate,
        status: "delivered",
        observedAt: "2025-01-01T00:00:00.000Z",
      }),
      false,
    );
    assert.equal(
      ledger.apply({ ...candidate, status: "delivered", observedAt: later }),
      true,
    );
    assert.equal(
      ledger.apply({ ...candidate, status: "failed", observedAt: later }),
      false,
    );
    assert.equal(ledger.due("a", later, 10).length, 0);
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "delivered",
    );
    assert.equal(
      sdk.history({
        tenantId: "b",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "submitted",
    );
    assert.equal(
      (
        f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM ucs_delivery_events WHERE tenant_id='a'",
          )
          .get() as { n: number }
      ).n,
      1,
    );
  } finally {
    f.close();
  }
});

test("unknown polls defer submitted items without changing their delivery state", async () => {
  const f = fixture();
  try {
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider: mockProvider(),
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => at,
    });
    sdk.send(
      { tenantId: "a", actorId: "sender", permissions: ["sms.send"] },
      { phone: "09123456789", text: "hello", purpose: "transactional" },
      "key",
    );
    await sdk.processOne({ tenantId: "a" });
    const ledger = sqliteDeliveryLedger(f.db);
    const candidate = ledger.due("a", later, 10)[0]!;
    assert.equal(
      ledger.defer({ ...candidate, phone: "+989999999999" }, later),
      false,
    );
    assert.equal(ledger.defer(candidate, later), true);
    assert.equal(ledger.due("a", later, 10).length, 1);
    assert.equal(ledger.due("a", beforeLater, 10).length, 0);
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "submitted",
    );
    f.db.prepare("UPDATE ucs_settings SET enabled=0 WHERE tenant_id='a'").run();
    assert.equal(ledger.due("a", "2026-01-02T00:00:00.000Z", 10).length, 0);
  } finally {
    f.close();
  }
});

test("Mediana worker poll persists verified delivery without resending", async () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE ucs_provider_accounts SET provider_id='mediana' WHERE tenant_id='a'",
      )
      .run();
    let sends = 0;
    let polls = 0;
    const provider = medianaProvider({
      apiKey: "TESTKEY",
      sendingNumber: "9890009999",
      fetch: async (url) => {
        if (String(url).endsWith("/sms/v1/send/sms")) {
          sends++;
          return new Response(
            JSON.stringify({
              meta: { code: "OK" },
              data: {
                succeed: true,
                smsItems: [{ smsItemId: "sms_123", isInBlackList: false }],
              },
            }),
            { status: 200 },
          );
        }
        polls++;
        return new Response(
          JSON.stringify({
            meta: {},
            data: {
              SmsItemId: "sms_123",
              Recipient: "09123456789",
              Status: "Delivered",
            },
          }),
          { status: 200 },
        );
      },
    });
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => at,
    });
    sdk.send(
      { tenantId: "a", actorId: "sender", permissions: ["sms.send"] },
      { phone: "09123456789", text: "hello", purpose: "transactional" },
      "key",
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    const errors: unknown[] = [];
    const poll = () =>
      pollDelivery({
        ledger: sqliteDeliveryLedger(f.db),
        tenants: ["a"],
        providerFor: () => provider,
        onError: ({ error }) => errors.push(error),
        now: () => new Date(Date.now() + 300_000),
        minimumAgeMs: 1_000,
      });
    assert.deepEqual(await poll(), { checked: 1, finalized: 1, errors: 0 });
    assert.deepEqual(await poll(), { checked: 0, finalized: 0, errors: 0 });
    assert.deepEqual(errors, []);
    assert.equal(sends, 1);
    assert.equal(polls, 1);
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "delivered",
    );
  } finally {
    f.close();
  }
});

test("unknown send requires provider ID and matching recipient before audited reconciliation", async () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE ucs_provider_accounts SET provider_id='mediana' WHERE tenant_id='a'",
      )
      .run();
    let sends = 0;
    let claimedId = "other_item";
    let claimedRecipient = "09123456789";
    const provider = medianaProvider({
      apiKey: "TESTKEY",
      sendingNumber: "9890009999",
      fetch: async (url) => {
        if (String(url).endsWith("/sms/v1/send/sms")) {
          sends++;
          return new Response("{}", { status: 500 });
        }
        return new Response(
          JSON.stringify({
            meta: {},
            data: {
              SmsItemId: claimedId,
              Recipient: claimedRecipient,
              Status: "Delivered",
            },
          }),
          { status: 200 },
        );
      },
    });
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => at,
    });
    const sent = sdk.send(
      { tenantId: "a", actorId: "sender", permissions: ["sms.send"] },
      { phone: "09123456789", text: "hello", purpose: "transactional" },
      "key",
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), "unknown");
    const ledger = sqliteDeliveryLedger(f.db);
    const admin = {
      tenantId: "a",
      actorId: "reviewer",
      permissions: ["sms.reconcile"],
    };
    assert.throws(
      () => ledger.unknown({ ...admin, permissions: [] }, sent.id),
      /permission_denied/,
    );
    assert.equal(ledger.unknown({ ...admin, tenantId: "b" }, sent.id), null);
    const reconcile = (itemId: string) =>
      reconcileUnknown({
        ledger,
        actor: admin,
        recipientId: sent.id,
        providerMessageId: itemId,
        providerFor: () => provider,
        now: () => new Date(Date.now() + 300_000),
      });
    assert.equal(await reconcile("sms_123"), "unchanged");
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "unknown",
    );
    claimedId = "sms_123";
    claimedRecipient = "09129999999";
    assert.equal(await reconcile("sms_123"), "unchanged");
    claimedRecipient = "09123456789";
    assert.equal(await reconcile("sms_123"), "delivered");
    assert.equal(await reconcile("sms_123"), "unchanged");
    assert.equal(sends, 1);
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "delivered",
    );
    assert.equal(
      (
        f.db
          .prepare(
            "SELECT phase FROM ucs_queue WHERE tenant_id='a' AND recipient_id=?",
          )
          .get(sent.id) as { phase: string }
      ).phase,
      "done",
    );
    assert.equal(
      (
        f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM ucs_audit_logs WHERE tenant_id='a' AND action='delivery.reconciled'",
          )
          .get() as { n: number }
      ).n,
      1,
    );
  } finally {
    f.close();
  }
});

test("a verified pending Mediana item leaves unknown and later polls to delivered", async () => {
  const f = fixture();
  try {
    f.db
      .prepare(
        "UPDATE ucs_provider_accounts SET provider_id='mediana' WHERE tenant_id='a'",
      )
      .run();
    let delivery = "SendToOperator";
    const provider = medianaProvider({
      apiKey: "TESTKEY",
      sendingNumber: "9890009999",
      fetch: async (url) =>
        String(url).endsWith("/sms/v1/send/sms")
          ? new Response("{}", { status: 500 })
          : new Response(
              JSON.stringify({
                meta: {},
                data: {
                  SmsItemId: "sms_123",
                  Recipient: "09123456789",
                  Status: delivery,
                },
              }),
              { status: 200 },
            ),
    });
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      provider,
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      now: () => at,
    });
    const sent = sdk.send(
      { tenantId: "a", actorId: "sender", permissions: ["sms.send"] },
      { phone: "09123456789", text: "hello", purpose: "transactional" },
      "key",
    );
    assert.equal(await sdk.processOne({ tenantId: "a" }), "unknown");
    const ledger = sqliteDeliveryLedger(f.db);
    const actor = {
      tenantId: "a",
      actorId: "reviewer",
      permissions: ["sms.reconcile"],
    };
    assert.equal(
      await reconcileUnknown({
        ledger,
        actor,
        recipientId: sent.id,
        providerMessageId: "sms_123",
        providerFor: () => provider,
        now: () => new Date(Date.now() + 300_000),
      }),
      "submitted",
    );
    delivery = "Delivered";
    assert.deepEqual(
      await pollDelivery({
        ledger,
        tenants: ["a"],
        providerFor: () => provider,
        onError: () => assert.fail("unexpected poll error"),
        now: () => new Date(Date.now() + 900_000),
        minimumAgeMs: 1_000,
      }),
      { checked: 1, finalized: 1, errors: 0 },
    );
    assert.equal(
      sdk.history({
        tenantId: "a",
        actorId: "reader",
        permissions: ["sms.history.read"],
      })[0]?.status,
      "delivered",
    );
    assert.equal(
      (
        f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM ucs_delivery_events WHERE tenant_id='a'",
          )
          .get() as { n: number }
      ).n,
      2,
    );
  } finally {
    f.close();
  }
});
