import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import Database from "better-sqlite3";

const version = 1;
const sql = readFileSync(
  new URL("../migrations/001_initial.sql", import.meta.url),
  "utf8",
);
const checksum = createHash("sha256").update(sql).digest("hex");
const confirmation = "APPLY_UCS_001";

export type MigrationStatus = {
  version: number;
  checksum: string;
  state: "pending" | "applied";
};

/** Read-only check of the SDK namespace and recorded migration checksum. */
export function sqliteMigrationStatus(db: Database.Database): MigrationStatus {
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'ucs_%' ORDER BY name",
    )
    .all() as { name: string }[];
  const hasLedger = tables.some(
    (table) => table.name === "ucs_schema_migrations",
  );
  if (!hasLedger) {
    if (tables.length) throw new Error("ucs_schema_untracked");
    return { version, checksum, state: "pending" };
  }
  const rows = db
    .prepare(
      "SELECT version,checksum FROM ucs_schema_migrations ORDER BY version",
    )
    .all() as { version: number; checksum: string }[];
  if (rows.length !== 1 || rows[0]?.version !== version)
    throw new Error("ucs_schema_version_unknown");
  if (rows[0].checksum !== checksum)
    throw new Error("ucs_schema_checksum_mismatch");
  return { version, checksum, state: "applied" };
}

/** Requires a separate new backup path and explicit confirmation; never runs on import. */
export async function applySqliteMigration(
  db: Database.Database,
  options: { backupPath: string; confirm: typeof confirmation },
): Promise<MigrationStatus> {
  if (options.confirm !== confirmation)
    throw new Error("migration_confirmation_required");
  if (db.inTransaction) throw new Error("migration_inside_transaction");
  const status = sqliteMigrationStatus(db);
  if (status.state === "applied") return status;
  if (db.name === ":memory:" || !isAbsolute(options.backupPath))
    throw new Error("migration_requires_file_and_absolute_backup");
  const backupPath = resolve(options.backupPath);
  const sourcePath = resolve(db.name);
  if (
    backupPath === sourcePath ||
    existsSync(backupPath) ||
    !existsSync(dirname(backupPath))
  )
    throw new Error("invalid_backup_path");

  await db.backup(backupPath);
  const backup = new Database(backupPath, {
    readonly: true,
    fileMustExist: true,
  });
  try {
    if (backup.pragma("integrity_check", { simple: true }) !== "ok")
      throw new Error("backup_integrity_failed");
    if ((backup.pragma("foreign_key_check") as unknown[]).length)
      throw new Error("backup_foreign_keys_failed");
  } finally {
    backup.close();
  }

  db.pragma("foreign_keys = ON");
  db.transaction(() => {
    if (sqliteMigrationStatus(db).state !== "pending")
      throw new Error("migration_state_changed");
    db.exec(sql);
    db.prepare(
      "INSERT INTO ucs_schema_migrations(version,applied_at,checksum) VALUES(?,?,?)",
    ).run(version, new Date().toISOString(), checksum);
    if (db.pragma("integrity_check", { simple: true }) !== "ok")
      throw new Error("migration_integrity_failed");
    if ((db.pragma("foreign_key_check") as unknown[]).length)
      throw new Error("migration_foreign_keys_failed");
  }).immediate();
  return sqliteMigrationStatus(db);
}
