import { createCommunicationSDK } from "@mobinkaram/ucs-core";
import { mockProvider } from "@mobinkaram/ucs-provider-mock";
import {
  Database,
  sqliteMigrationStatus,
  sqliteStore,
} from "@mobinkaram/ucs-storage-sqlite";

const globalForDemo = globalThis as typeof globalThis & {
  ucsDemoDb?: Database.Database;
};

export function getDatabase(): Database.Database {
  if (globalForDemo.ucsDemoDb?.open) return globalForDemo.ucsDemoDb;
  const path = process.env.UCS_DEMO_DB_PATH;
  if (!path) throw new Error("UCS_DEMO_DB_PATH is required");
  const db = new Database(path, { fileMustExist: true });
  if (sqliteMigrationStatus(db).state !== "applied") {
    db.close();
    throw new Error("Run the demo setup command before starting the app");
  }
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  globalForDemo.ucsDemoDb = db;
  return db;
}

const provider = mockProvider();
export function getCommunication() {
  const db = getDatabase();
  return createCommunicationSDK({
    store: sqliteStore(db),
    provider,
    accountId: "mock",
    enabled: () => true,
    scheduleEnabled: () => true,
    templatesEnabled: () => true,
    maySend: (scope, phone, purpose) =>
      !db
        .prepare(
          "SELECT 1 FROM ucs_opt_outs WHERE tenant_id=? AND phone=? AND purpose=?",
        )
        .get(scope.tenantId, phone, purpose),
  });
}

export function listHostRecipients(tenantId: string): Array<{
  username: string;
  phone: string;
}> {
  return getDatabase()
    .prepare(
      "SELECT username,phone FROM demo_users WHERE tenant_id=? AND phone IS NOT NULL AND active=1 ORDER BY username",
    )
    .all(tenantId) as Array<{ username: string; phone: string }>;
}

export function listEnabledTenants(): string[] {
  return (
    getDatabase()
      .prepare(
        "SELECT t.id FROM ucs_tenants t JOIN ucs_settings s ON s.tenant_id=t.id WHERE t.enabled=1 AND s.enabled=1 ORDER BY t.id",
      )
      .all() as { id: string }[]
  ).map((row) => row.id);
}
