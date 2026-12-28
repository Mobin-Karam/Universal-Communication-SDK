import type { Id, Instant, Json, Scope, SecretRef } from "./common.ts";
export type Purpose = "transactional" | "marketing";
export type RecipientStatus =
  | "queued"
  | "processing"
  | "retry_wait"
  | "submitted"
  | "delivered"
  | "failed"
  | "unknown"
  | "canceled";
export type Content =
  | { kind: "text"; text: string }
  | { kind: "template"; templateVersionId: Id; values: Record<string, string> }
  | { kind: "pattern"; templateVersionId: Id; values: Record<string, string> };
export type RecipientInput =
  { type: "contact"; id: Id } | { type: "phone"; phone: string };
export interface SendRequest {
  channel: "sms";
  purpose: Purpose;
  recipients: RecipientInput[];
  content: Content;
  accountId?: Id;
  sendAt?: Instant;
}
export interface Message extends Scope {
  id: Id;
  actorId: Id;
  accountId: Id;
  accountVersion: number;
  senderSnapshot: string;
  purpose: Purpose;
  content: Content;
  idempotencyKey: string;
  requestHash: string;
  createdAt: Instant;
  sendAt?: Instant;
}
export interface Recipient extends Scope {
  id: Id;
  messageId: Id;
  phone: string;
  status: RecipientStatus;
  providerMessageId?: string;
  updatedAt: Instant;
}
export interface Account extends Scope {
  id: Id;
  providerId: string;
  label: string;
  publicConfig: Record<string, Json>;
  credentialRef: SecretRef;
  active: boolean;
  version: number;
}
export interface Contact extends Scope {
  id: Id;
  displayName: string;
  phone: string;
  source: "host" | "local";
}
export interface TemplateVersion extends Scope {
  id: Id;
  templateId: Id;
  version: number;
  name: string;
  content: string;
  variables: string[];
}
export interface EventEnvelope extends Scope {
  id: Id;
  type: string;
  occurredAt: Instant;
  schemaVersion: number;
  payload: Json;
}
export interface Automation extends Scope {
  id: Id;
  eventType: string;
  enabled: boolean;
  condition: Json;
  action: Json;
  version: number;
}
export interface Schedule extends Scope {
  id: Id;
  nextAt: Instant;
  zone: string;
  recurrence?: string;
  enabled: boolean;
}
export interface Job extends Scope {
  id: Id;
  recipientId: Id;
  dueAt: Instant;
  phase: "ready" | "leased" | "done" | "dead" | "held";
  fence: number;
  leaseUntil?: Instant;
  dispatchStarted: boolean;
}
export interface Claim extends Job {
  phase: "leased";
  leaseUntil: Instant;
}
export interface Attempt extends Scope {
  id: Id;
  recipientId: Id;
  fence: number;
  startedAt: Instant;
  outcome?: "accepted" | "rejected" | "unknown";
}
export interface DeliveryEvent extends Scope {
  id: Id;
  recipientId: Id;
  accountId: Id;
  providerEventId: string;
  status: RecipientStatus;
  occurredAt: Instant;
}
