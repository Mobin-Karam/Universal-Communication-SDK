import assert from "node:assert/strict";
import test from "node:test";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { memoryStore } from "../../storage-memory/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { createHttpHandler } from "../src/index.ts";

test("template HTTP routes authenticate, gate writes, scope versions and enqueue rendered snapshots", async () => {
  let enabled = true;
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    templatesEnabled: () => enabled,
    maySend: () => true,
  });
  const handle = createHttpHandler({
    sdk,
    prefix: "/custom/sms",
    authenticate: async (request) =>
      request.headers.get("Authorization") === "test"
        ? {
            tenantId: request.headers.get("Tenant") ?? "a",
            actorId: "user",
            permissions:
              request.headers.get("Role") === "manager"
                ? ["sms.templates.manage", "sms.send"]
                : ["sms.send"],
          }
        : null,
    verifyCsrf: async (request) => request.headers.get("X-CSRF") === "valid",
  });
  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    headers: Record<string, string> = {},
  ) =>
    new Request(`http://localhost/custom/sms${path}`, {
      method,
      headers: {
        Authorization: "test",
        Role: "manager",
        "X-CSRF": "valid",
        "Content-Type": "application/json",
        "Idempotency-Key": "template-key",
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const definition = {
    templateId: "welcome",
    name: "Welcome",
    content: "Hi {{name}}",
    expectedVersion: null,
    tenantId: "b",
  };
  assert.equal(
    (
      await handle(
        request("/templates", "GET", undefined, { Authorization: "" }),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await handle(
        request("/templates", "POST", definition, { Role: "sender" }),
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await handle(
        request("/templates", "POST", definition, { "X-CSRF": "bad" }),
      )
    ).status,
    403,
  );
  const created = await handle(request("/templates", "POST", definition));
  assert.equal(created.status, 201);
  const first = (await created.json()).data as {
    id: string;
    tenantId: string;
    version: number;
  };
  assert.equal(first.tenantId, "a");
  assert.equal(
    (await handle(request("/templates", "POST", definition))).status,
    409,
  );
  assert.equal(
    (
      await handle(
        request(`/templates/${first.id}`, "GET", undefined, { Tenant: "b" }),
      )
    ).status,
    404,
  );
  const preview = await handle(
    request(`/templates/${first.id}/preview`, "POST", {
      values: { name: "Sara" },
    }),
  );
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).data.text, "Hi Sara");
  assert.equal(
    (
      await handle(
        request(`/templates/${first.id}/preview`, "POST", { values: {} }),
      )
    ).status,
    400,
  );
  const body = {
    channel: "sms",
    purpose: "transactional",
    recipients: [{ type: "phone", phone: "09123456789" }],
    content: {
      kind: "template",
      templateVersionId: first.id,
      values: { name: "Sara" },
    },
  };
  assert.equal(
    (await handle(request("/messages", "POST", body, { Tenant: "b" }))).status,
    404,
  );
  assert.equal(
    (await handle(request("/messages", "POST", body, { Role: "sender" })))
      .status,
    202,
  );
  const revision = await handle(
    request("/templates", "POST", { ...definition, expectedVersion: 1 }),
  );
  assert.equal(revision.status, 201);
  const secondId = (await revision.json()).data.id as string;
  assert.equal(
    (
      await handle(
        request("/messages", "POST", {
          ...body,
          content: { ...body.content, templateVersionId: secondId },
        }),
      )
    ).status,
    409,
  );
  enabled = false;
  assert.equal((await handle(request("/templates"))).status, 403);
  assert.equal((await handle(request("/messages", "POST", body))).status, 403);
  enabled = true;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(provider.sent[0]?.text, "Hi Sara");
});
