# Production Safety Rules & Approval Gates

Enforced by `AGENTS.md`, `prisma/schema.prisma`, and
`prisma/migrations/20261231000100_immutability_triggers/migration.sql`.

## Absolute Prohibitions
- Never permanently delete an issued PO, revision, immutable snapshot, archived PDF,
  attachment, or audit record (UI, API, scripts, migrations, cron, seed, deploy hooks).
- No hard-delete endpoints for issued POs, revisions, documents, or audit logs;
  cancellation is status-based only.
- Never modify an issued PO number, issued snapshot, or archived PDF. Corrections create
  a new revision (`Rev 02`, ...) with the original base PO number retained.
- No `ON DELETE CASCADE` on issued POs, revisions, documents, attachments, or audit logs;
  restrictive `ON DELETE RESTRICT` and soft-deactivate master data.
- Never modify historical issued documents when master data (company, customer, vendor,
  product, pricing, template version) changes.
- Audit logging is append-only; no edit/delete interfaces.
- Drafts may be soft-deleted only with an audit entry and remain recoverable.
- Never reuse a cancelled/issued PO number; never allocate official numbers from row
  counts or frontend code.

## Commands Forbidden Against Production
`prisma migrate reset`, `prisma db push --force-reset`,
`prisma db push --accept-data-loss`, `DROP DATABASE`, `DROP TABLE`,
`TRUNCATE`, unrestricted `DELETE`, destructive seeding.

## Mandatory Deployment Gate
1. Reviewed migration SQL → 2. staging test → 3. verified pre-migration backup →
   4. explicit owner approval → 5. `prisma migrate deploy` only.

## Backup Claim Rule
Backup protection is **not** operational until a successful **isolated restore test**
has been completed and recorded (`npm run backup:restore` refuses to target
`DATABASE_URL` or `MIGRATION_DATABASE_URL`).

## Environment & Secret Hygiene
`.env`, `.env.*` (except `.env.example`), private PDFs, customer attachments,
database dumps/backups, credentials and keys are excluded by `.gitignore`.
Runtime DB account has no DDL/DROP privileges; migration and backup accounts are
separate and never placed in the runtime application environment.
