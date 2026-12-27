import type { Outcome, Provider } from "@mobinkaram/ucs-core";
import {
  boundedJson,
  discardBody,
  record,
} from "../../provider-http-internal/src.ts";

const endpoint = "https://api.mediana.ir/sms/v1/send/sms";

/** Public metadata only; the secret value belongs in a server-side store. */
export const medianaManifest = {
  id: "mediana",
  displayName: "Mediana",
  capabilities: { singleTextSend: true },
  fields: [
    { key: "apiKey", label: "API key", type: "secret", required: true },
    {
      key: "sendingNumber",
      label: "Sender number",
      type: "text",
      required: true,
    },
  ],
} as const;

export type MedianaConfig = {
  apiKey: string;
  sendingNumber: string;
  /** Supply only a trusted transport. The provider origin is fixed. */
  fetch?: typeof fetch;
};
export type MedianaDelivery = "delivered" | "failed" | "pending" | "unknown";
export interface MedianaProvider extends Provider {
  deliveryStatus(
    smsItemId: string,
    expectedPhone?: string,
  ): Promise<MedianaDelivery>;
}

function normalizedRecipient(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\+989\d{9}$/.test(value)) return value;
  if (/^989\d{9}$/.test(value)) return `+${value}`;
  if (/^09\d{9}$/.test(value)) return `+98${value.slice(1)}`;
  return null;
}

function mapResponse(body: unknown, httpStatus: number): Outcome {
  const envelope = record(body);
  if (httpStatus === 401)
    return {
      kind: "rejected",
      code: "mediana_401",
      confirmedNotAccepted: true,
    };
  if (httpStatus !== 200) return { kind: "unknown", code: "http_response" };
  const meta = record(envelope?.meta);
  const data = record(envelope?.data);
  if (meta?.code !== "OK" || data?.succeed !== true)
    return { kind: "unknown", code: "invalid_response" };
  const items = data.smsItems;
  if (!Array.isArray(items) || items.length !== 1)
    return { kind: "unknown", code: "invalid_sms_items" };
  const item = record(items[0]);
  if (item?.isInBlackList === true)
    return { kind: "unknown", code: "mediana_blacklist" };
  const id = item?.smsItemId;
  if (
    item?.isInBlackList !== false ||
    typeof id !== "string" ||
    id.length < 1 ||
    id.length > 128
  )
    return { kind: "unknown", code: "invalid_sms_item" };
  return { kind: "accepted", id };
}

/** Uses the documented normal-SMS endpoint with exactly one recipient. */
export function medianaProvider(config: MedianaConfig): MedianaProvider {
  if (!/^[\x21-\x7e]{1,512}$/.test(config.apiKey))
    throw new Error("invalid_mediana_api_key");
  if (!/^\d{6,20}$/.test(config.sendingNumber))
    throw new Error("invalid_mediana_sending_number");
  const transport = config.fetch ?? fetch;
  return {
    async deliveryStatus(smsItemId, expectedPhone): Promise<MedianaDelivery> {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(smsItemId)) return "unknown";
      if (expectedPhone !== undefined && !/^\+989\d{9}$/.test(expectedPhone))
        return "unknown";
      try {
        const response = await transport(
          `https://api.mediana.ir/sms/v1/send-requests/status/sms-item/${encodeURIComponent(smsItemId)}`,
          {
            method: "GET",
            headers: { "X-API-KEY": config.apiKey, Accept: "application/json" },
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(8_000),
          },
        );
        if (response.status !== 200) {
          await discardBody(response);
          return "unknown";
        }
        const data = record(record(await boundedJson(response))?.data);
        if (data?.SmsItemId !== smsItemId) return "unknown";
        if (
          expectedPhone !== undefined &&
          normalizedRecipient(data.Recipient) !== expectedPhone
        )
          return "unknown";
        switch (data.Status) {
          case "Delivered":
            return "delivered";
          case "Failed":
          case "Canceled":
          case "MessageBlackListed":
          case "Undelivered":
            return "failed";
          case "SendToOperator":
            return "pending";
          default:
            return "unknown";
        }
      } catch {
        return "unknown";
      }
    },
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
      try {
        const response = await transport(endpoint, {
          method: "POST",
          headers: {
            "X-API-KEY": config.apiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sendingNumber: config.sendingNumber,
            recipients: [`0${input.to.slice(3)}`],
            messageText: input.text,
          }),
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
        return mapResponse(await boundedJson(response), response.status);
      } catch {
        return { kind: "unknown", code: "transport_error" };
      }
    },
  };
}
