import assert from "node:assert/strict";
import test from "node:test";
import { smsIrManifest, smsIrProvider } from "../src/index.ts";

const input = { to: "+989123456789", text: "سلام", key: "tenant:message" };
const json = (status: number, data: unknown = null, httpStatus = 200) =>
  new Response(JSON.stringify({ status, message: "result", data }), {
    status: httpStatus,
    headers: { "content-type": "application/json" },
  });

test("SMS.ir sends one phone through the documented bulk endpoint", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const provider = smsIrProvider({
    apiKey: "TESTKEY",
    lineNumber: "30004505000017",
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init! });
      return json(1, {
        packId: "fixture-pack",
        messageIds: [86522023],
        cost: 2,
      });
    },
  });
  assert.deepEqual(await provider.send(input), {
    kind: "accepted",
    id: "86522023",
  });
  assert.equal(requests[0]?.url, "https://api.sms.ir/v1/send/bulk");
  assert.equal(requests[0]?.init.method, "POST");
  assert.equal(requests[0]?.init.redirect, "manual");
  assert.equal(requests[0]?.init.signal instanceof AbortSignal, true);
  assert.equal(
    (requests[0]?.init.headers as Record<string, string>)["X-API-KEY"],
    "TESTKEY",
  );
  assert.deepEqual(JSON.parse(requests[0]?.init.body as string), {
    lineNumber: 30004505000017,
    messageText: "سلام",
    mobiles: ["09123456789"],
  });
  assert.deepEqual(smsIrManifest.capabilities, { singleTextSend: true });
  assert.equal(JSON.stringify(smsIrManifest).includes("TESTKEY"), false);
});

test("SMS.ir explicit failures are terminal or bounded retryable", async () => {
  for (const [status, httpStatus, expected] of [
    [
      104,
      400,
      { kind: "rejected", code: "smsir_104", confirmedNotAccepted: true },
    ],
    [
      20,
      429,
      {
        kind: "rejected",
        code: "smsir_20",
        confirmedNotAccepted: true,
        retryable: true,
      },
    ],
    [0, 500, { kind: "unknown", code: "server_response" }],
  ] as const) {
    const provider = smsIrProvider({
      apiKey: "TESTKEY",
      lineNumber: "30004505000017",
      fetch: async () => json(status, null, httpStatus),
    });
    assert.deepEqual(await provider.send(input), expected);
  }
  const blacklisted = smsIrProvider({
    apiKey: "TESTKEY",
    lineNumber: "30004505000017",
    fetch: async () => json(1, { messageIds: [0] }),
  });
  assert.deepEqual(await blacklisted.send(input), {
    kind: "rejected",
    code: "smsir_blacklist",
    confirmedNotAccepted: true,
  });
});

test("SMS.ir uncertain transport and malformed responses remain unknown", async () => {
  const responses: Array<() => Promise<Response>> = [
    async () => {
      throw new Error("secret-bearing transport exception");
    },
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.invalid" },
      }),
    async () => new Response("broken JSON"),
    async () => json(1, { messageIds: [] }),
    async () => json(1, { messageIds: [null] }),
    async () => json(1, { messageIds: [1, 2] }),
    async () => json(1, { messageIds: [86522023] }, 400),
    async () => new Response("x".repeat(65_537)),
  ];
  for (const response of responses) {
    const provider = smsIrProvider({
      apiKey: "TESTKEY",
      lineNumber: "30004505000017",
      fetch: response,
    });
    const outcome = await provider.send(input);
    assert.equal(outcome.kind, "unknown");
    assert.equal(JSON.stringify(outcome).includes("TESTKEY"), false);
  }
});

test("invalid local inputs and configuration do not make a provider request", async () => {
  let calls = 0;
  const provider = smsIrProvider({
    apiKey: "TESTKEY",
    lineNumber: "30004505000017",
    fetch: async () => {
      calls++;
      return json(1);
    },
  });
  assert.equal((await provider.send({ ...input, to: "bad" })).kind, "rejected");
  assert.equal((await provider.send({ ...input, text: "" })).kind, "rejected");
  assert.equal(calls, 0);
  assert.throws(() => smsIrProvider({ apiKey: "bad\nkey", lineNumber: "123" }));
  assert.throws(() =>
    smsIrProvider({ apiKey: "TESTKEY", lineNumber: "999999999999999999" }),
  );
});
