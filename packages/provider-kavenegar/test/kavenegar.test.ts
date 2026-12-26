import assert from "node:assert/strict";
import test from "node:test";
import { kavenegarManifest, kavenegarProvider } from "../src/index.ts";

const input = { to: "+989123456789", text: "سلام", key: "tenant:message" };
const json = (status: number, entries: unknown = null) =>
  new Response(JSON.stringify({ return: { status }, entries }), {
    status: status === 200 ? 200 : 400,
    headers: { "content-type": "application/json" },
  });

test("Kavenegar uses the documented fixed endpoint and stable local ID", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const provider = kavenegarProvider({
    apiKey: "TESTKEY",
    sender: "10004346",
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init! });
      return json(200, [{ messageid: 8792343, status: 1 }]);
    },
  });
  assert.deepEqual(await provider.send(input), {
    kind: "accepted",
    id: "8792343",
  });
  assert.deepEqual(await provider.send(input), {
    kind: "accepted",
    id: "8792343",
  });
  assert.equal(requests.length, 2);
  assert.equal(
    requests[0]?.url,
    "https://api.kavenegar.com/v1/TESTKEY/sms/send.json",
  );
  assert.equal(requests[0]?.init.method, "POST");
  assert.equal(requests[0]?.init.redirect, "manual");
  assert.equal(requests[0]?.init.signal instanceof AbortSignal, true);
  const form = requests[0]?.init.body as URLSearchParams;
  assert.equal(form.get("receptor"), input.to);
  assert.equal(form.get("message"), input.text);
  assert.equal(form.get("sender"), "10004346");
  assert.match(form.get("localid")!, /^\d+$/);
  assert.equal(
    form.get("localid"),
    (requests[1]?.init.body as URLSearchParams).get("localid"),
  );
  assert.deepEqual(kavenegarManifest.capabilities, { singleTextSend: true });
  assert.equal(JSON.stringify(kavenegarManifest).includes("TESTKEY"), false);
});

test("documented rejections are mapped without blindly retrying ambiguity", async () => {
  for (const [providerCode, expected] of [
    [
      411,
      { kind: "rejected", code: "kavenegar_411", confirmedNotAccepted: true },
    ],
    [
      429,
      {
        kind: "rejected",
        code: "kavenegar_429",
        confirmedNotAccepted: true,
        retryable: true,
      },
    ],
    [409, { kind: "unknown", code: "kavenegar_409" }],
  ] as const) {
    const provider = kavenegarProvider({
      apiKey: "TESTKEY",
      fetch: async () => json(providerCode),
    });
    assert.deepEqual(await provider.send(input), expected);
  }
});

test("network, redirect, server and malformed results remain unknown", async () => {
  const responses: Array<() => Promise<Response>> = [
    async () => {
      throw new Error("request failed with secret URL");
    },
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.invalid" },
      }),
    async () =>
      new Response(
        JSON.stringify({
          return: { status: 200 },
          entries: [{ messageid: 3 }],
        }),
        { status: 500 },
      ),
    async () => new Response("broken JSON"),
    async () => json(200, []),
    async () => json(200, [{ status: 1 }]),
    async () => new Response("x".repeat(65_537)),
  ];
  for (const response of responses) {
    const provider = kavenegarProvider({ apiKey: "TESTKEY", fetch: response });
    const outcome = await provider.send(input);
    assert.equal(outcome.kind, "unknown");
    assert.equal(JSON.stringify(outcome).includes("TESTKEY"), false);
  }
});

test("invalid local inputs never reach the provider", async () => {
  let calls = 0;
  const provider = kavenegarProvider({
    apiKey: "TESTKEY",
    fetch: async () => {
      calls++;
      return json(200);
    },
  });
  assert.equal((await provider.send({ ...input, to: "bad" })).kind, "rejected");
  assert.equal((await provider.send({ ...input, text: "" })).kind, "rejected");
  assert.equal(calls, 0);
  assert.throws(() => kavenegarProvider({ apiKey: "https://invalid.test" }));
});
