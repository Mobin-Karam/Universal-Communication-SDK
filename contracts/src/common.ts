/** Portable contracts only; no runtime implementation. */
export type Id = string;
export type Instant = string; // ISO 8601 UTC; validate at boundaries
export type Json =
  null | boolean | number | string | Json[] | { [key: string]: Json };
export interface Scope {
  readonly tenantId: Id;
}
export interface Principal extends Scope {
  actorId: Id;
  kind: "user" | "service";
  permissions: readonly string[];
}
export interface PageRequest {
  cursor?: string;
  limit: number;
}
export interface Page<T> {
  items: T[];
  nextCursor?: string;
}
export interface Money {
  amountMinor: number;
  currency: string;
  estimated: boolean;
}
export interface SecretRef {
  id: Id;
  keyVersion: string;
}
export interface ApiError {
  code: string;
  message: string;
  details?: Json;
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError };
