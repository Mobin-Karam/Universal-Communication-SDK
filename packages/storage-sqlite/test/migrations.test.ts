import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applySqliteMigration,
  Database,
  sqliteMigrationStatus,
} from "../src/index.ts";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ucs-migrate-"));
  const db = new Database(join(dir, "host.sqlite"));
  db.exec(
    "CREATE TABLE host_records(id INTEGER PRIMARY KEY, value TEXT NOT NULL); INSERT INTO host_records(value) VALUES('preserve');",
  );
  return {
    db,
    backupPath: join(dir, "before-ucs.sqlite"),
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("migration backs up host data and commits schema with checksum", async () => {
  const f = fixture();
  try {
    const pending = sqliteMigrationStatus(f.db);
    assert.equal(pending.state, "pending");
    assert.equal(existsSync(f.backupPath), false);
    const applied = await applySqliteMigration(f.db, {
      backupPath: f.backupPath,
      confirm: "APPLY_UCS_001",
    });
    assert.equal(applied.state, "applied");
    assert.equal(applied.checksum, pending.checksum);
    assert.equal(
      f.db.prepare("SELECT value FROM host_records").pluck().get(),
      "preserve",
    );
    const backup = new Database(f.backupPath, { readonly: true });
    try {
      assert.equal(
        backup.prepare("SELECT value FROM host_records").pluck().get(),
        "preserve",
      );
      assert.equal(
        backup
          .prepare(
            "SELECT count(*) FROM sqlite_master WHERE name='ucs_messages'",
          )
          .pluck()
          .get(),
        0,
      );
    } finally {
      backup.close();
    }
    assert.deepEqual(sqliteMigrationStatus(f.db), applied);
    assert.deepEqual(
      await applySqliteMigration(f.db, {
        backupPath: f.backupPath,
        confirm: "APPLY_UCS_001",
      }),
      applied,
    );
  } finally {
    f.close();
  }
});

test("migration rejects missing confirmation, backup collision and untracked schema", async () => {
  const f = fixture();
  try {
    await assert.rejects(
      applySqliteMigration(f.db, {
        backupPath: f.backupPath,
        confirm: "WRONG" as "APPLY_UCS_001",
      }),
      /migration_confirmation_required/,
    );
    await assert.rejects(
      applySqliteMigration(f.db, {
        backupPath: f.db.name,
        confirm: "APPLY_UCS_001",
      }),
      /invalid_backup_path/,
    );
    assert.equal(existsSync(f.backupPath), false);
    f.db.exec("CREATE TABLE ucs_collision(id TEXT)");
    assert.throws(() => sqliteMigrationStatus(f.db), /ucs_schema_untracked/);
  } finally {
    f.close();
  }
});

test("migration refuses an altered checksum", async () => {
  const f = fixture();
  try {
    await applySqliteMigration(f.db, {
      backupPath: f.backupPath,
      confirm: "APPLY_UCS_001",
    });
    f.db
      .prepare(
        "UPDATE ucs_schema_migrations SET checksum='altered' WHERE version=1",
      )
      .run();
    assert.throws(
      () => sqliteMigrationStatus(f.db),
      /ucs_schema_checksum_mismatch/,
    );
  } finally {
    f.close();
  }
});

test("migration status rejects an incomplete recorded schema", async () => {
  const f = fixture();
  try {
    await applySqliteMigration(f.db, {
      backupPath: f.backupPath,
      confirm: "APPLY_UCS_001",
    });
    f.db.exec("DROP TABLE ucs_audit_logs");
    assert.throws(() => sqliteMigrationStatus(f.db), /ucs_schema_incomplete/);
  } finally {
    f.close();
  }
});
