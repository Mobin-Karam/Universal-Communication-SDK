import assert from "node:assert/strict";
import test from "node:test";
import { medianaManifest, medianaProvider } from "../src/index.ts";

const input = { to: "+989123456789", text: "سلام", key: "tenant:message" };
const json = (succeed: boolean, items: unknown, httpStatus = 200) =>
  new Response(
    JSON.stringify({
      meta: { code: succeed ? "OK" : "BadRequest", errorMessage: null },
      data: { succeed, smsItems: items },
    }),
    { status: httpStatus, headers: { "content-type": "application/json" } },
  );

test("Mediana uses the documented normal SMS endpoint and success item", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const provider = medianaProvider({
    apiKey: "TESTKEY",
    sendingNumber: "9890009999",
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init! });
      return json(true, [
        {
          smsItemId: "989394083499_187484315",
          recipient: "989394083499",
          isInBlackList: false,
        },
      ]);
    },
  });
  assert.deepEqual(await provider.send(input), {
    kind: "accepted",
    id: "989394083499_187484315",
  });
  assert.equal(requests[0]?.url, "https://api.mediana.ir/sms/v1/send/sms");
  assert.equal(requests[0]?.init.method, "POST");
  assert.equal(requests[0]?.init.redirect, "manual");
  assert.equal(requests[0]?.init.signal instanceof AbortSignal, true);
  assert.equal(
    (requests[0]?.init.headers as Record<string, string>)["X-API-KEY"],
    "TESTKEY",
  );
  assert.deepEqual(JSON.parse(requests[0]?.init.body as string), {
    sendingNumber: "9890009999",
    recipients: ["09123456789"],
    messageText: "سلام",
  });
  assert.deepEqual(medianaManifest.capabilities, { singleTextSend: true });
  assert.equal(JSON.stringify(medianaManifest).includes("TESTKEY"), false);
});

test("Mediana documented auth error is terminal", async () => {
  const provider = medianaProvider({
    apiKey: "TESTKEY",
    sendingNumber: "9890009999",
    fetch: async () => json(false, [], 401),
  });
  assert.deepEqual(await provider.send(input), {
    kind: "rejected",
    code: "mediana_401",
    confirmedNotAccepted: true,
  });
});

test("Mediana uncertain and malformed outcomes stay held", async () => {
  const responses: Array<() => Promise<Response>> = [
    async () => {
      throw new Error("secret-bearing transport exception");
    },
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.invalid" },
      }),
    async () => json(true, [{ smsItemId: "id", isInBlackList: false }], 500),
    async () => json(false, [], 400),
    async () => json(true, []),
    async () => json(true, [{ smsItemId: "id", isInBlackList: true }]),
    async () =>
      json(true, [
        { smsItemId: "id", isInBlackList: false },
        { smsItemId: "id2", isInBlackList: false },
      ]),
    async () => json(true, [{ smsItemId: 123, isInBlackList: false }]),
    async () => new Response("broken JSON"),
    async () => new Response("x".repeat(65_537)),
  ];
  for (const response of responses) {
    const provider = medianaProvider({
      apiKey: "TESTKEY",
      sendingNumber: "9890009999",
      fetch: response,
    });
    const outcome = await provider.send(input);
    assert.equal(outcome.kind, "unknown");
    assert.equal(JSON.stringify(outcome).includes("TESTKEY"), false);
  }
});

test("invalid local inputs and configuration do not make a provider request", async () => {
  let calls = 0;
  const provider = medianaProvider({
    apiKey: "TESTKEY",
    sendingNumber: "9890009999",
    fetch: async () => {
      calls++;
      return json(true, [{ smsItemId: "id", isInBlackList: false }]);
    },
  });
  assert.equal((await provider.send({ ...input, to: "bad" })).kind, "rejected");
  assert.equal((await provider.send({ ...input, text: "" })).kind, "rejected");
  assert.equal(calls, 0);
  assert.throws(() =>
    medianaProvider({ apiKey: "bad\nkey", sendingNumber: "9890009999" }),
  );
  assert.throws(() =>
    medianaProvider({ apiKey: "TESTKEY", sendingNumber: "bad" }),
  );
});

test("Mediana delivery lookup is fixed-origin, bounded and fails closed", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  let status = "Delivered";
  let id = "sms_123";
  const provider = medianaProvider({
    apiKey: "TESTKEY",
    sendingNumber: "9890009999",
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init! });
      return new Response(
        JSON.stringify({
          meta: {},
          data: { SmsItemId: id, Recipient: "09123456789", Status: status },
        }),
        { status: 200 },
      );
    },
  });
  assert.equal(await provider.deliveryStatus("bad/id"), "unknown");
  assert.equal(requests.length, 0);
  assert.equal(await provider.deliveryStatus("sms_123"), "delivered");
  assert.equal(
    await provider.deliveryStatus("sms_123", "+989123456789"),
    "delivered",
  );
  assert.equal(
    await provider.deliveryStatus("sms_123", "+989111111111"),
    "unknown",
  );
  assert.equal(
    requests[0]?.url,
    "https://api.mediana.ir/sms/v1/send-requests/status/sms-item/sms_123",
  );
  assert.equal(requests[0]?.init.method, "GET");
  assert.equal(requests[0]?.init.redirect, "manual");
  status = "SendToOperator";
  assert.equal(await provider.deliveryStatus("sms_123"), "pending");
  status = "Canceled";
  assert.equal(await provider.deliveryStatus("sms_123"), "failed");
  status = "Unexpected";
  assert.equal(await provider.deliveryStatus("sms_123"), "unknown");
  id = "different";
  status = "Delivered";
  assert.equal(await provider.deliveryStatus("sms_123"), "unknown");
});
