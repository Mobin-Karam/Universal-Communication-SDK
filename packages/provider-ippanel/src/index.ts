import type { Outcome, Provider } from "@mobinkaram/ucs-core";
import {
  boundedJson,
  discardBody,
  record,
} from "../../provider-http-internal/src.ts";

const endpoint = "https://edge.ippanel.com/v1/api/send";

/** Public metadata only; the secret value belongs in a server-side store. */
export const ipPanelManifest = {
  id: "ippanel",
  displayName: "IPPanel Edge",
  capabilities: { singleTextSend: true },
  fields: [
    {
      key: "accessKey",
      label: "API key or token",
      type: "secret",
      required: true,
    },
    { key: "fromNumber", label: "Sender number", type: "text", required: true },
  ],
} as const;

export type IpPanelConfig = {
  accessKey: string;
  fromNumber: string;
  /** Supply only a trusted transport. The provider origin is fixed. */
  fetch?: typeof fetch;
};

function mapResponse(body: unknown, httpStatus: number): Outcome {
  const envelope = record(body);
  const meta = record(envelope?.meta);
  if (meta?.status === false && (httpStatus === 401 || httpStatus === 422))
    return {
      kind: "rejected",
      code: `ippanel_${httpStatus}`,
      confirmedNotAccepted: true,
    };
  if (meta?.status !== true || httpStatus < 200 || httpStatus >= 300)
    return { kind: "unknown", code: "invalid_response" };
  const data = record(envelope?.data);
  const ids = data?.message_outbox_ids;
  if (!Array.isArray(ids) || ids.length !== 1)
    return { kind: "unknown", code: "invalid_message_ids" };
  const id = ids[0];
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    return { kind: "unknown", code: "invalid_message_id" };
  return { kind: "accepted", id: String(id) };
}

/** Uses the documented webservice endpoint with exactly one recipient. */
export function ipPanelProvider(config: IpPanelConfig): Provider {
  if (!/^[\x21-\x7e]{1,512}$/.test(config.accessKey))
    throw new Error("invalid_ippanel_access_key");
  if (!/^\+[1-9]\d{6,14}$/.test(config.fromNumber))
    throw new Error("invalid_ippanel_from_number");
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
      try {
        const response = await transport(endpoint, {
          method: "POST",
          headers: {
            Authorization: config.accessKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sending_type: "webservice",
            from_number: config.fromNumber,
            message: input.text,
            params: { recipients: [input.to] },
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
