import type { Id, ApiError, Page } from "./common.ts";
import type {
  SendRequest,
  RecipientStatus,
  TemplateVersion,
} from "./domain.ts";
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
  saveTemplate(
    body: Pick<TemplateVersion, "templateId" | "name" | "content"> & {
      expectedVersion: number | null;
    },
  ): Promise<Envelope<TemplateVersion>>;
  templates(limit?: number): Promise<Envelope<{ items: TemplateVersion[] }>>;
  templateVersion(id: Id): Promise<Envelope<TemplateVersion>>;
  previewTemplate(
    id: Id,
    values: Record<string, string>,
  ): Promise<Envelope<{ text: string }>>;
}
