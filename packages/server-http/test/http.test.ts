import assert from "node:assert/strict";
import test from "node:test";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { memoryStore } from "../../storage-memory/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { createHttpHandler } from "../src/index.ts";

test("HTTP boundary requires authentication, CSRF and permission", async () => {
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider: mockProvider(),
    accountId: "mock",
    enabled: () => true,
    maySend: () => true,
  });
  const handle = createHttpHandler({
    sdk,
    authenticate: async (r) =>
      r.headers.get("Authorization") === "test"
        ? {
            tenantId: "a",
            actorId: "u",
            permissions:
              r.headers.get("Permission") === "send"
                ? ["sms.send", "sms.history.read"]
                : [],
          }
        : null,
    verifyCsrf: async (r) => r.headers.get("X-CSRF") === "valid",
  });
  const make = (headers: Record<string, string>) =>
    new Request("http://localhost/api/ucs/v1/sms/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "k",
        ...headers,
      },
      body: JSON.stringify({
        channel: "sms",
        recipients: [{ type: "phone", phone: "09123456789" }],
        content: { kind: "text", text: "Hello" },
        purpose: "transactional",
      }),
    });
  assert.equal((await handle(make({}))).status, 401);
  assert.equal((await handle(make({ Authorization: "test" }))).status, 403);
  assert.equal(
    (await handle(make({ Authorization: "test", "X-CSRF": "valid" }))).status,
    403,
  );
  const ok = await handle(
    make({ Authorization: "test", Permission: "send", "X-CSRF": "valid" }),
  );
  assert.equal(ok.status, 202);
  const history = await handle(
    new Request("http://localhost/api/ucs/v1/sms/messages", {
      headers: { Authorization: "test", Permission: "send" },
    }),
  );
  assert.equal(history.status, 200);
  const body = (await history.json()) as {
    data: {
      items: Array<{ id: string; statusCounts: Record<string, number> }>;
    };
  };
  assert.equal(body.data.items.length, 1);
  assert.equal(body.data.items[0]?.statusCounts.queued, 1);
});
test("HTTP scheduling and cancellation require explicit permission, feature and CSRF", async () => {
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider: mockProvider(),
    accountId: "mock",
    enabled: () => true,
    scheduleEnabled: () => true,
    maySend: () => true,
    now: () => "2026-01-01T00:00:00.000Z",
  });
  const handle = createHttpHandler({
    sdk,
    authenticate: async (request) => ({
      tenantId: request.headers.get("Tenant") ?? "a",
      actorId: "u",
      permissions:
        request.headers.get("Schedule") === "yes"
          ? ["sms.send", "sms.schedule", "sms.history.read"]
          : ["sms.send", "sms.history.read"],
    }),
    verifyCsrf: async (request) => request.headers.get("X-CSRF") === "valid",
  });
  const headers = {
    "content-type": "application/json",
    "Idempotency-Key": "scheduled",
    "X-CSRF": "valid",
    Schedule: "yes",
  };
  const make = (sendAt: string, extra: Record<string, string> = {}) =>
    new Request("http://localhost/api/ucs/v1/sms/messages", {
      method: "POST",
      headers: { ...headers, ...extra },
      body: JSON.stringify({
        channel: "sms",
        purpose: "transactional",
        recipients: [{ type: "phone", phone: "09123456789" }],
        content: { kind: "text", text: "Scheduled" },
        sendAt,
      }),
    });
  const sendAt = "2026-01-01T00:05:00.000Z";
  assert.equal((await handle(make(sendAt, { Schedule: "no" }))).status, 403);
  assert.equal((await handle(make("2026-01-01T00:05:00Z"))).status, 400);
  const queued = await handle(make(sendAt));
  assert.equal(queued.status, 202);
  const { data } = (await queued.json()) as { data: { messageId: string } };
  const cancel = (extra: Record<string, string> = {}) =>
    new Request(`http://localhost/api/ucs/v1/sms/messages/${data.messageId}`, {
      method: "DELETE",
      headers: { "X-CSRF": "valid", Schedule: "yes", ...extra },
    });
  assert.equal((await handle(cancel({ "X-CSRF": "missing" }))).status, 403);
  assert.equal((await handle(cancel({ Schedule: "no" }))).status, 403);
  assert.equal((await handle(cancel({ Tenant: "b" }))).status, 404);
  assert.equal((await handle(cancel())).status, 200);
  assert.equal((await handle(cancel())).status, 409);
});
test("HTTP resume requires queue permission, CSRF, tenant scope, and an enabled scheduler", async () => {
  let time = Date.parse("2026-01-01T00:00:00.000Z");
  let scheduleEnabled = true;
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
  const handle = createHttpHandler({
    sdk,
    authenticate: async (request) => ({
      tenantId: request.headers.get("Tenant") ?? "a",
      actorId: "operator",
      permissions:
        request.headers.get("Queue") === "yes"
          ? ["sms.queue.manage"]
          : ["sms.send", "sms.schedule"],
    }),
    verifyCsrf: async (request) => request.headers.get("X-CSRF") === "valid",
  });
  const send = await handle(
    new Request("http://localhost/api/ucs/v1/sms/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": "resume-http",
        "X-CSRF": "valid",
      },
      body: JSON.stringify({
        channel: "sms",
        purpose: "transactional",
        recipients: [{ type: "phone", phone: "09123456789" }],
        content: { kind: "text", text: "Scheduled" },
        sendAt: "2026-01-01T00:05:00.000Z",
      }),
    }),
  );
  assert.equal(send.status, 202);
  const id = ((await send.json()) as { data: { messageId: string } }).data
    .messageId;
  scheduleEnabled = false;
  time += 300_000;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
  const resume = (headers: Record<string, string> = {}) =>
    new Request(`http://localhost/api/ucs/v1/sms/messages/${id}/resume`, {
      method: "POST",
      headers: { "X-CSRF": "valid", Queue: "yes", ...headers },
    });
  assert.equal((await handle(resume({ "X-CSRF": "bad" }))).status, 403);
  assert.equal((await handle(resume({ Queue: "no" }))).status, 403);
  assert.equal((await handle(resume({ Tenant: "b" }))).status, 404);
  assert.equal((await handle(resume())).status, 403);
  scheduleEnabled = true;
  assert.equal((await handle(resume())).status, 200);
  assert.equal((await handle(resume())).status, 409);
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(provider.sent.length, 1);
});
