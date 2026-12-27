import type { Id, ApiError, Page } from "./common.ts";
import type { SendRequest, RecipientStatus } from "./domain.ts";
import type { ProviderManifest } from "./provider.ts";
export type Envelope<T> =
  { data: T; requestId: Id } | { error: ApiError; requestId: Id };
export interface Queued {
  messageId: Id;
  status: "queued";
}
export interface Canceled {
  messageId: Id;
  status: "canceled";
}
export interface Resumed {
  messageId: Id;
  status: "queued";
}
export interface MessageSummary {
  id: Id;
  statusCounts: Partial<Record<RecipientStatus, number>>;
  createdAt: string;
}
export interface PublicAccount {
  id: Id;
  providerId: string;
  label: string;
  active: boolean;
  configured: boolean;
  version: number;
}
export interface SmsClient {
  send(body: SendRequest, idempotencyKey: string): Promise<Envelope<Queued>>;
  cancel(messageId: Id): Promise<Envelope<Canceled>>;
  resume(messageId: Id): Promise<Envelope<Resumed>>;
  history(cursor?: string): Promise<Envelope<Page<MessageSummary>>>;
  providers(): Promise<Envelope<ProviderManifest[]>>;
  accounts(): Promise<Envelope<PublicAccount[]>>;
}
