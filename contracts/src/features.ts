import type { Capability, ProviderFactory } from "./provider.ts";
import type { Json } from "./common.ts";
export type FeatureId =
  | "messaging"
  | "bulk"
  | "contacts"
  | "groups"
  | "templates"
  | "variables"
  | "automations"
  | "scheduler"
  | "queue"
  | "history"
  | "delivery"
  | "inbox"
  | "campaigns"
  | "analytics"
  | "balance"
  | "audit"
  | "permissions"
  | "multiTenant"
  | "webhooks"
  | "diagnostics";
export interface FeatureManifest {
  id: FeatureId;
  requires: FeatureId[];
  permissions: string[];
  capabilitiesAny: Capability[];
  status: "planned";
}
export interface PluginManifest {
  id: string;
  version: string;
  contractVersion: 1;
  requires: FeatureId[];
}
export interface PluginContext {
  registerProvider(factory: ProviderFactory): void;
  registerFeature(feature: FeatureManifest): void;
}
export interface Plugin {
  manifest: PluginManifest;
  register(ctx: PluginContext): void;
  dispose?(): Promise<void>;
}
export interface DeploymentConfig {
  mode: "embedded" | "standalone" | "remote";
  framework: string;
  storage: {
    adapter: string;
    orm: string;
    mode: "shared" | "separate" | "remote";
  };
  features: Partial<Record<FeatureId, boolean>>;
  providers: string[];
  queue: { adapter: string; durable: boolean };
  locale: string;
  timezone: string;
  enabled: boolean;
  options?: Json;
}
