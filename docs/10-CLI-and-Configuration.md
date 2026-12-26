# 10 — CLI & Configuration
[[../README]]
[Example JSON](../examples/nextjs-sqlite.config.json). Config declarative no secret value. Composition root injects real clients, does not eval strings from UI. Config layering: deploy capabilities → tenant settings subset → operation flags; safe deny and validation. Runtime credentials referenced from secret store. No admin arbitrary plugin install.
## Proposed CLI (not executable)
- ucs init --dry-run: inspect package.json, router, ORM, DB, auth and design-system; detect unsupported combo; output planned files/deps/schema + diff; never read .env values into logs.
- ucs init --apply: explicit confirmation and current file hashes; refuse conflict; create scoped integration, migrations not auto-applied.
- ucs validate: feature DAG, adapter capabilities, tenant safety, runtime support, provider availability.
- ucs migrate plan/apply/status: backup check, lock, checksum, version; no DROP/overwrite unless explicitly approved.
- ucs doctor: redacted runtime, DB FK, storage locality, queue lease, network allowlist, scheduler heartbeat; no network send.
- ucs generate provider NAME: scaffold manifest, adapter, fixtures, README.
- ucs export / uninstall: preview data retention, drain/disable, remove generated hooks only with confirmation.
- ucs upgrade: compat and migration diff, rollback instructions; never overwrite unrelated code.
## Configuration rules
Default mock provider, enabled=false until owner activation + explicit live config. Require messaging for bulk/scheduler, queue durable for automation; webhooks require verifier or polling alternative; multiTenant requires trusted tenant resolver. Reject serverless+local file DB in ephemeral multi-instance runner. Validate provider account capabilities and required pattern mappings. Secrets env refs or stored encrypted refs. Default timezone Asia/Tehran, supported locales fa/en. Storage shared/separate/remote; outbox if separate. Do not enable incompatible selection silently.
