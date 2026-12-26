import type { Id, Instant, Json, Money, Result } from "./common.ts";
export type Capability =
  | "text"
  | "bulk"
  | "pattern"
  | "balance"
  | "delivery"
  | "inbox"
  | "webhooks"
  | "quote"
  | "idempotency";
export interface ProviderField {
  key: string;
  label: string;
  kind: "text" | "secret" | "select";
  required: boolean;
  options?: { label: string; value: string }[];
  help?: string;
}
export interface ProviderManifest {
  id: string;
  name: string;
  contractVersion: 1;
  docs: string;
  fields: ProviderField[];
  capabilities: Partial<
    Record<Capability, "supported" | "unsupported" | "unverified">
  >;
  status: "planned" | "fixture-tested" | "live-verified";
}
export interface ProviderSend {
  requestId: Id;
  recipientId: Id;
  to: string;
  sender: string;
  payload:
    | { kind: "text"; text: string }
    | {
        kind: "pattern";
        patternId: string;
        parameters: Record<string, string>;
      };
  idempotencyKey: string;
}
export type ProviderOutcome =
  | { kind: "accepted"; providerMessageId: string }
  | {
      kind: "rejected";
      code: string;
      retryable: boolean;
      retryAfterSeconds?: number;
      confirmedNotAccepted: true;
    }
  | { kind: "unknown"; code: string };
export interface ProviderReceipt {
  providerMessageId: string;
  status: "submitted" | "delivered" | "failed" | "unknown";
  occurredAt: Instant;
  providerEventId?: string;
}
export interface InboxItem {
  id: string;
  from: string;
  text: string;
  receivedAt: Instant;
}
export interface SmsProvider {
  readonly manifest: ProviderManifest;
  send(input: ProviderSend): Promise<ProviderOutcome>;
  probe(): Promise<Result<{ detail: string }>>; // must not send
  sendBulk?(
    inputs: ProviderSend[],
  ): Promise<Array<{ recipientId: Id; outcome: ProviderOutcome }>>;
  getStatus?(ids: string[]): Promise<ProviderReceipt[]>;
  getBalance?(): Promise<Result<Money>>;
  quote?(input: ProviderSend): Promise<Result<Money>>;
  inbox?(
    cursor?: string,
  ): Promise<Result<{ items: InboxItem[]; nextCursor?: string }>>;
  verifyWebhook?(
    raw: Uint8Array,
    headers: Readonly<Record<string, string>>,
  ): Promise<
    Result<{ eventId: string; receipts: ProviderReceipt[]; metadata?: Json }>
  >;
}
export interface ProviderFactory {
  manifest: ProviderManifest;
  create(
    config: Readonly<Record<string, Json>>,
    credentials: Readonly<Record<string, string>>,
  ): SmsProvider;
}
