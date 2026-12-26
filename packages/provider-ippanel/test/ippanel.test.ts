import assert from "node:assert/strict";
import test from "node:test";
import { ipPanelManifest, ipPanelProvider } from "../src/index.ts";

const input = { to: "+989123456789", text: "سلام", key: "tenant:message" };
const json = (status: boolean, data: unknown, httpStatus = 200) =>
  new Response(
    JSON.stringify({
      data,
      meta: { status, message_code: status ? "200-1" : "400-1" },
    }),
    {
      status: httpStatus,
      headers: { "content-type": "application/json" },
    },
  );

test("IPPanel uses the documented webservice endpoint and authorization", async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const provider = ipPanelProvider({
    accessKey: "TESTKEY",
    fromNumber: "+983000505",
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init! });
      return json(true, { message_outbox_ids: [1123544244] });
    },
  });
  assert.deepEqual(await provider.send(input), {
    kind: "accepted",
    id: "1123544244",
  });
  assert.equal(requests[0]?.url, "https://edge.ippanel.com/v1/api/send");
  assert.equal(requests[0]?.init.method, "POST");
  assert.equal(requests[0]?.init.redirect, "manual");
  assert.equal(requests[0]?.init.signal instanceof AbortSignal, true);
  assert.equal(
    (requests[0]?.init.headers as Record<string, string>).Authorization,
    "TESTKEY",
  );
  assert.deepEqual(JSON.parse(requests[0]?.init.body as string), {
    sending_type: "webservice",
    from_number: "+983000505",
    message: "سلام",
    params: { recipients: ["+989123456789"] },
  });
  assert.deepEqual(ipPanelManifest.capabilities, { singleTextSend: true });
  assert.equal(JSON.stringify(ipPanelManifest).includes("TESTKEY"), false);
});

test("documented authentication and validation errors are definitive", async () => {
  for (const status of [401, 422]) {
    const provider = ipPanelProvider({
      accessKey: "TESTKEY",
      fromNumber: "+983000505",
      fetch: async () => json(false, null, status),
    });
    assert.deepEqual(await provider.send(input), {
      kind: "rejected",
      code: `ippanel_${status}`,
      confirmedNotAccepted: true,
    });
  }
});

test("IPPanel keeps uncertain failures held", async () => {
  const responses: Array<() => Promise<Response>> = [
    async () => {
      throw new Error("secret-bearing transport exception");
    },
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://other.invalid" },
      }),
    async () => json(true, { message_outbox_ids: [1123544244] }, 500),
    async () => json(false, null, 400),
    async () => json(true, { message_outbox_ids: [] }),
    async () => json(true, { message_outbox_ids: [null] }),
    async () => json(true, { message_outbox_ids: [1, 2] }),
    async () => new Response("broken JSON"),
    async () => new Response("x".repeat(65_537)),
  ];
  for (const response of responses) {
    const provider = ipPanelProvider({
      accessKey: "TESTKEY",
      fromNumber: "+983000505",
      fetch: response,
    });
    const outcome = await provider.send(input);
    assert.equal(outcome.kind, "unknown");
    assert.equal(JSON.stringify(outcome).includes("TESTKEY"), false);
  }
});

test("invalid local inputs and configuration do not make a provider request", async () => {
  let calls = 0;
  const provider = ipPanelProvider({
    accessKey: "TESTKEY",
    fromNumber: "+983000505",
    fetch: async () => {
      calls++;
      return json(true, { message_outbox_ids: [1] });
    },
  });
  assert.equal((await provider.send({ ...input, to: "bad" })).kind, "rejected");
  assert.equal((await provider.send({ ...input, text: "" })).kind, "rejected");
  assert.equal(calls, 0);
  assert.throws(() =>
    ipPanelProvider({ accessKey: "bad\nkey", fromNumber: "+983000505" }),
  );
  assert.throws(() =>
    ipPanelProvider({ accessKey: "TESTKEY", fromNumber: "3000505" }),
  );
});
