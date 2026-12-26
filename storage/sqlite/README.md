# SQLite schema and migration

`001_initial.sql` creates the SDK's `ucs_*` tables. The canonical SQL is copied into the `@mobinkaram/ucs-storage-sqlite` package and checked byte-for-byte during package validation. The SQL does not start or commit a transaction; the migration runner owns the atomic schema and version-record commit.

The adapter exposes `sqliteMigrationStatus(db)` for read-only inspection and `applySqliteMigration(db, { backupPath, confirm: "APPLY_UCS_001" })` for a reviewed application. The latter requires a file-based `better-sqlite3` connection, a new absolute backup path in an existing directory, and explicit confirmation. It creates a SQLite online backup, checks its integrity and foreign keys, then applies the schema and checksum record in one immediate transaction. It never runs on import or request handling. An existing untracked `ucs_*` table, changed checksum, unknown version, or incomplete recorded schema is rejected.

Before migrating a host database, inspect its schema and SQLite version, quiesce host writers, review the exact file and operation, verify a restore on staging, and arrange a persistent backup outside the runtime volume. Do not run this migration against production without a reviewed backup and approval. The API does not supervise host writers or prove that a backup can be restored in the actual deployment.

The current schema is an alpha starter. Phone numbers and message bodies are plaintext; credential rotation, quota, retention, delivery reconciliation and broader provider account handling are unfinished. Keep the SDK disabled for live sending until those controls and their tests are complete.

After migration, provision `ucs_tenants`, `ucs_settings`, and `ucs_provider_accounts` through an authorized server-side setup flow. All three persisted switches must be enabled before the current SQLite store will enqueue or dispatch; they default to disabled. A job held while disabled needs a reviewed resume flow, which is not implemented yet.
