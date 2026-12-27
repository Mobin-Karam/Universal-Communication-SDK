import assert from "node:assert/strict";
import test from "node:test";
import {
  createCommunicationSDK,
  messageCursor,
  SdkError,
} from "../src/index.ts";
import { memoryStore } from "../../storage-memory/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";

const actor = (
  tenantId: string,
  permissions = ["sms.send", "sms.history.read"],
) => ({ tenantId, actorId: "admin", permissions });
test("enqueue is scoped, idempotent, authorized and dispatched through mock", async () => {
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  const intent = {
    phone: "09123456789",
    text: "Hello",
    purpose: "transactional" as const,
  };
  const first = sdk.send(actor("a"), intent, "k1");
  assert.equal(first.phone, "+989123456789");
  assert.equal(sdk.send(actor("a"), intent, "k1").id, first.id);
  assert.throws(
    () => sdk.send(actor("a"), { ...intent, text: "changed" }, "k1"),
    (e: unknown) => e instanceof SdkError && e.code === "idempotency_conflict",
  );
  assert.notEqual(sdk.send(actor("b"), intent, "k1").id, first.id);
  assert.equal(sdk.history(actor("b")).length, 1);
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(sdk.history(actor("a"))[0]?.status, "submitted");
  assert.equal(provider.sent.length, 1);
  assert.throws(
    () => sdk.history(actor("a", [])),
    (e: unknown) => e instanceof SdkError && e.code === "forbidden",
  );
});
test("scheduled mock send is gated, idempotent, due-time bound, and cancelable before dispatch", async () => {
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let scheduleEnabled = false;
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    scheduleEnabled: () => scheduleEnabled,
    maySend: () => true,
    now: () => new Date(time).toISOString(),
  });
  const sendAt = "2026-01-01T00:10:00.000Z";
  const intent = {
    phone: "09123456789",
    text: "Scheduled",
    purpose: "transactional" as const,
    sendAt,
  };
  const scheduler = actor("a", [
    "sms.send",
    "sms.schedule",
    "sms.history.read",
  ]);
  assert.throws(() => sdk.send(actor("a"), intent, "key"), /forbidden/);
  assert.throws(() => sdk.send(scheduler, intent, "key"), /feature_disabled/);
  scheduleEnabled = true;
  assert.throws(
    () =>
      sdk.send(scheduler, { ...intent, sendAt: "2026-01-01T00:10:00Z" }, "bad"),
    /invalid_schedule/,
  );
  assert.throws(
    () =>
      sdk.send(
        scheduler,
        { ...intent, sendAt: "2025-12-31T23:59:59.000Z" },
        "past",
      ),
    /invalid_schedule/,
  );
  const queued = sdk.send(scheduler, intent, "key");
  assert.equal(queued.sendAt, sendAt);
  assert.equal(sdk.send(scheduler, intent, "key").id, queued.id);
  assert.throws(
    () =>
      sdk.send(
        scheduler,
        { ...intent, sendAt: "2026-01-01T00:11:00.000Z" },
        "key",
      ),
    /idempotency_conflict/,
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.throws(
    () => sdk.cancel({ ...scheduler, tenantId: "b" }, queued.id),
    /not_found/,
  );
  assert.throws(
    () => sdk.cancel({ ...scheduler, actorId: "other" }, queued.id),
    /not_found/,
  );
  assert.throws(() => sdk.cancel(actor("a"), queued.id), /forbidden/);
  assert.equal(sdk.cancel(scheduler, queued.id).status, "canceled");
  assert.throws(() => sdk.cancel(scheduler, queued.id), /cancel_conflict/);
  time += 600_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.equal(provider.sent.length, 0);
  const next = sdk.send(
    scheduler,
    { ...intent, sendAt: "2026-01-01T00:20:00.000Z" },
    "next",
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  time += 600_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(
    sdk.history(scheduler).find((row) => row.id === next.id)?.status,
    "submitted",
  );
  assert.equal(provider.sent.length, 1);
});
test("disabling the scheduler before due time holds work without provider HTTP", async () => {
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let enabled = true;
  let allowed = true;
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    scheduleEnabled: () => enabled,
    maySend: () => allowed,
    now: () => new Date(time).toISOString(),
  });
  const actorWithSchedule = actor("a", [
    "sms.send",
    "sms.schedule",
    "sms.history.read",
  ]);
  const held = sdk.send(
    actorWithSchedule,
    {
      phone: "09123456789",
      text: "Scheduled",
      purpose: "transactional",
      sendAt: "2026-01-01T00:05:00.000Z",
    },
    "disabled-at-due",
  );
  const canceled = sdk.send(
    actorWithSchedule,
    {
      phone: "09123456789",
      text: "Cancel while held",
      purpose: "transactional",
      sendAt: "2026-01-01T00:05:00.000Z",
    },
    "cancel-held",
  );
  enabled = false;
  time += 300_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
  assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.equal(provider.sent.length, 0);
  assert.equal(sdk.cancel(actorWithSchedule, canceled.id).status, "canceled");
  const operator = actor("a", ["sms.queue.manage"]);
  assert.throws(() => sdk.resume(actor("a"), held.id), /forbidden/);
  assert.throws(
    () => sdk.resume({ ...operator, tenantId: "b" }, held.id),
    /not_found/,
  );
  assert.throws(() => sdk.resume(operator, held.id), /feature_disabled/);
  enabled = true;
  allowed = false;
  assert.throws(() => sdk.resume(operator, held.id), /suppressed/);
  allowed = true;
  assert.equal(sdk.resume(operator, held.id).status, "queued");
  assert.throws(() => sdk.resume(operator, held.id), /resume_conflict/);
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(provider.sent.length, 1);
});
test("ambiguous provider result is held for reconciliation", async () => {
  const provider = mockProvider("unknown");
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  sdk.send(
    actor("a"),
    { phone: "+989123456789", text: "Hello", purpose: "transactional" },
    "k1",
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), "unknown");
  const unknownId = sdk.history(actor("a"))[0]!.id;
  assert.throws(
    () => sdk.resume(actor("a", ["sms.queue.manage"]), unknownId),
    /resume_conflict/,
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.equal(provider.sent.length, 1);
});
test("suppression and feature switch block sending", async () => {
  const provider = mockProvider();
  let enabled = true,
    consent = true;
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => enabled,
    maySend: () => consent,
  });
  const intent = {
    phone: "09123456789",
    text: "Hello",
    purpose: "marketing" as const,
  };
  consent = false;
  assert.throws(() => sdk.send(actor("a"), intent, "k1"));
  consent = true;
  sdk.send(actor("a"), intent, "k1");
  enabled = false;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
  assert.equal(provider.sent.length, 0);
});
test("history cursor preserves rows sharing a timestamp", () => {
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider: mockProvider(),
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
    now: () => "2026-01-01T00:00:00.000Z",
  });
  sdk.send(
    actor("a"),
    { phone: "09123456789", text: "One", purpose: "transactional" },
    "one",
  );
  sdk.send(
    actor("a"),
    { phone: "09123456789", text: "Two", purpose: "transactional" },
    "two",
  );
  const first = sdk.history(actor("a"), 1)[0]!;
  const second = sdk.history(actor("a"), 1, messageCursor(first))[0]!;
  assert.notEqual(first.id, second.id);
});
test("provider timeout becomes unknown without another dispatch", async () => {
  let calls = 0;
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    accountId: "mock",
    provider: {
      send: () => {
        calls++;
        return new Promise(() => {});
      },
    },
    enabled: () => true,
    maySend: () => true,
    providerTimeoutMs: 5,
  });
  sdk.send(
    actor("a"),
    { phone: "09123456789", text: "Hello", purpose: "transactional" },
    "k",
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), "unknown");
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.equal(calls, 1);
});
test("confirmed transient rejection waits, retries with a cap, then dead letters", async () => {
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let calls = 0;
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
    now: () => new Date(time).toISOString(),
    random: () => 0.5,
    retryMaxAttempts: 3,
    provider: {
      async send() {
        calls++;
        return {
          kind: "rejected",
          code: "busy",
          confirmedNotAccepted: true,
          retryable: true,
        };
      },
    },
  });
  sdk.send(
    actor("a"),
    { phone: "09123456789", text: "Hello", purpose: "transactional" },
    "retry",
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), "retry_wait");
  assert.equal(sdk.history(actor("a"))[0]?.status, "retry_wait");
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  time += 5_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "retry_wait");
  time += 10_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "failed");
  time += 1_000_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
  assert.equal(calls, 3);
});
test("permanent rejection is terminal and missing confirmation is held", async () => {
  for (const confirmed of [true, false]) {
    let calls = 0;
    const sdk = createCommunicationSDK({
      store: memoryStore(),
      accountId: "mock",
      enabled: () => true,
      maySend: () => true,
      provider: {
        async send() {
          calls++;
          return {
            kind: "rejected",
            code: "no",
            confirmedNotAccepted: confirmed,
            retryable: true,
          } as never;
        },
      },
    });
    sdk.send(
      actor("a"),
      { phone: "09123456789", text: "Hello", purpose: "transactional" },
      "k",
    );
    assert.equal(
      await sdk.processOne({ tenantId: "a" }),
      confirmed ? "retry_wait" : "unknown",
    );
    if (!confirmed) assert.equal(await sdk.processOne({ tenantId: "a" }), null);
    assert.equal(calls, 1);
  }
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider: mockProvider("reject"),
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  sdk.send(
    actor("a"),
    { phone: "09123456789", text: "Hello", purpose: "transactional" },
    "k",
  );
  assert.equal(await sdk.processOne({ tenantId: "a" }), "failed");
  assert.equal(await sdk.processOne({ tenantId: "a" }), null);
});
