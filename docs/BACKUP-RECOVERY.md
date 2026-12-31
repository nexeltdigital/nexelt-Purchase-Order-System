# Backup & Recovery

> **Backup protection is NOT operational** until a successful isolated restore test has
> been completed and recorded. No restore test has been performed yet (no off-site
> destination or test database supplied).

## Design
- **Schedule**: daily at 02:00 IST (`scripts/cron-backup.ts`, `/api/cron/backup`
  protected by `CRON_SECRET`).
- **Scope**: logical MySQL dump of all tables (`BACKUP_DATABASE_URL`, read-only account)
  plus private document/attachment object inventory; manifest with SHA-256 checksums.
- **Encryption**: AES-256-GCM (`src/lib/backup.ts`, `NEXELT1` header, random salt/IV,
  authenticated tag) using `BACKUP_ENCRYPTION_PASSPHRASE`. Tampered ciphertext fails decryption.
- **Destination**: independent off-host S3-compatible bucket with versioning/Object Lock
  and append-only credentials (no delete permission).
- **Retention**: 30 daily / 12 weekly / 12 monthly; `selectRetentionCandidates` protects
  the latest successful backup, the latest verified-restore backup, and representative
  daily/weekly/monthly snapshots before pruning expired candidates.

## Restore Verification (mandatory)
Run only against a **separate isolated database**:
```
npm run backup:restore -- --manifest-key=<manifest-key> --target-database-url=<isolated-db-url>
```
`scripts/restore.ts` refuses to target `DATABASE_URL` or `MIGRATION_DATABASE_URL`, verifies
manifest checksums, decrypts, restores into the isolated DB, and records the verification
result. Only after a successful isolated restore may backup protection be considered
operational.

## Recovery Objectives (targets, not yet verified)
RPO ≤ 24 hours (daily backup); RTO depends on off-site throughput and isolated restore
timing — measure and record during the first restore verification.
