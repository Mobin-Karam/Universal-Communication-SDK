import type { Outcome, Provider } from "@mobinkaram/ucs-core";
import {
  boundedJson,
  discardBody,
  record,
} from "../../provider-http-internal/src.ts";

const endpoint = "https://api.sms.ir/v1/send/bulk";
const terminalCodes = new Set([
  10, 11, 12, 13, 14, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 113,
  114, 115, 116, 117, 118, 119, 123,
]);

/** Public metadata only; the secret value belongs in a server-side store. */
export const smsIrManifest = {
  id: "smsir",
  displayName: "SMS.ir",
  capabilities: { singleTextSend: true },
  fields: [
    { key: "apiKey", label: "API key", type: "secret", required: true },
    { key: "lineNumber", label: "Sender line", type: "text", required: true },
  ],
} as const;

export type SmsIrConfig = {
  apiKey: string;
  lineNumber: string;
  /** Supply only a trusted transport. The provider origin is fixed. */
  fetch?: typeof fetch;
};

function mapResponse(body: unknown, httpOk: boolean): Outcome {
  const envelope = record(body);
  const status = envelope?.status;
  if (typeof status !== "number" || !Number.isInteger(status))
    return { kind: "unknown", code: "invalid_response" };
  if (status !== 1) {
    if (status === 20)
      return {
        kind: "rejected",
        code: "smsir_20",
        confirmedNotAccepted: true,
        retryable: true,
      };
    if (terminalCodes.has(status))
      return {
        kind: "rejected",
        code: `smsir_${status}`,
        confirmedNotAccepted: true,
      };
    return { kind: "unknown", code: `smsir_${status}` };
  }
  if (!httpOk) return { kind: "unknown", code: "http_response_mismatch" };
  const data = record(envelope?.data);
  const ids = data?.messageIds;
  if (!Array.isArray(ids) || ids.length !== 1)
    return { kind: "unknown", code: "invalid_message_ids" };
  const id = ids[0];
  if (id === 0)
    return {
      kind: "rejected",
      code: "smsir_blacklist",
      confirmedNotAccepted: true,
    };
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    return { kind: "unknown", code: "invalid_message_id" };
  return { kind: "accepted", id: String(id) };
}

/** Uses the documented bulk endpoint with exactly one mobile. */
export function smsIrProvider(config: SmsIrConfig): Provider {
  if (
    !config.apiKey ||
    config.apiKey.length > 512 ||
    /[\r\n]/.test(config.apiKey)
  )
    throw new Error("invalid_smsir_api_key");
  if (
    !/^\d{3,18}$/.test(config.lineNumber) ||
    !Number.isSafeInteger(Number(config.lineNumber))
  )
    throw new Error("invalid_smsir_line_number");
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
      const body = JSON.stringify({
        lineNumber: Number(config.lineNumber),
        messageText: input.text,
        mobiles: [`0${input.to.slice(3)}`],
      });
      try {
        const response = await transport(endpoint, {
          method: "POST",
          headers: {
            "X-API-KEY": config.apiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body,
          redirect: "manual",
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        });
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
