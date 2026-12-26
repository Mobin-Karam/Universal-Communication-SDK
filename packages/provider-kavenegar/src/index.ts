import { createHash } from "node:crypto";
import type { Outcome, Provider } from "@mobinkaram/ucs-core";
import {
  boundedJson,
  discardBody,
  record,
} from "../../provider-http-internal/src.ts";

const endpoint = "https://api.kavenegar.com";
const permanentCodes = new Set([
  400, 401, 403, 404, 405, 406, 407, 411, 412, 413, 414, 416, 417, 418, 420,
  422, 424, 426, 427, 501, 607,
]);
const temporaryCodes = new Set([429, 451]);

/** Public metadata only. Credentials must remain in a server-side secret store. */
export const kavenegarManifest = {
  id: "kavenegar",
  displayName: "Kavenegar",
  capabilities: { singleTextSend: true },
  fields: [
    { key: "apiKey", label: "API key", type: "secret", required: true },
    { key: "sender", label: "Sender line", type: "text", required: false },
  ],
} as const;

export type KavenegarConfig = {
  apiKey: string;
  sender?: string;
  /** Supply only a trusted transport. The provider origin is fixed. */
  fetch?: typeof fetch;
};

function localId(key: string): string {
  const hex = createHash("sha256").update(key).digest("hex").slice(0, 16);
  return (BigInt(`0x${hex}`) & 0x7fffffffffffffffn || 1n).toString(10);
}

function mapResponse(body: unknown, httpOk: boolean): Outcome {
  const envelope = record(body);
  const result = record(envelope?.return);
  const code = result?.status;
  if (typeof code !== "number" || !Number.isInteger(code))
    return { kind: "unknown", code: "invalid_response" };
  if (code !== 200) {
    if (temporaryCodes.has(code))
      return {
        kind: "rejected",
        code: `kavenegar_${code}`,
        confirmedNotAccepted: true,
        retryable: true,
      };
    if (permanentCodes.has(code))
      return {
        kind: "rejected",
        code: `kavenegar_${code}`,
        confirmedNotAccepted: true,
      };
    return { kind: "unknown", code: `kavenegar_${code}` };
  }
  if (!httpOk) return { kind: "unknown", code: "http_response_mismatch" };
  const entries = envelope?.entries;
  if (!Array.isArray(entries) || entries.length !== 1)
    return { kind: "unknown", code: "invalid_entries" };
  const entry = record(entries[0]);
  const id = entry?.messageid;
  if (
    (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) &&
    (typeof id !== "string" || !/^\d+$/.test(id))
  )
    return { kind: "unknown", code: "invalid_message_id" };
  return { kind: "accepted", id: String(id) };
}

/** Only single immediate SMS send is implemented. No live call occurs until send() is invoked. */
export function kavenegarProvider(config: KavenegarConfig): Provider {
  if (!/^[A-Za-z0-9]{1,256}$/.test(config.apiKey))
    throw new Error("invalid_kavenegar_api_key");
  if (config.sender !== undefined && !/^\+?[0-9]{3,30}$/.test(config.sender))
    throw new Error("invalid_kavenegar_sender");
  const transport = config.fetch ?? fetch;
  return {
    async send(input): Promise<Outcome> {
      if (
        !/^\+989\d{9}$/.test(input.to) ||
        !input.text.trim() ||
        input.text.length > 1_600 ||
        !input.key
      )
        return {
          kind: "rejected",
          code: "invalid_input",
          confirmedNotAccepted: true,
        };
      const body = new URLSearchParams({
        receptor: input.to,
        message: input.text,
        localid: localId(input.key),
      });
      if (config.sender) body.set("sender", config.sender);
      try {
        const response = await transport(
          `${endpoint}/v1/${config.apiKey}/sms/send.json`,
          {
            method: "POST",
            headers: {
              "content-type": "application/x-www-form-urlencoded",
              accept: "application/json",
            },
            body,
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
          },
        );
        if (response.status >= 300 && response.status < 400) {
          await discardBody(response);
          return { kind: "unknown", code: "redirect_response" };
        }
        if (response.status >= 500) {
          await discardBody(response);
          return { kind: "unknown", code: "server_response" };
        }
        return mapResponse(await boundedJson(response), response.ok);
      } catch {
        return { kind: "unknown", code: "transport_error" };
      }
    },
  };
}
