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
