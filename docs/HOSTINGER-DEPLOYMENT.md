# Hostinger Deployment

## Prerequisites (pending owner access)
- Hostinger Business plan with Node.js 22, MySQL, GitHub auto-deploy, cron jobs.
- Private persistent document storage and a separate off-host S3-compatible backup bucket.
- Secrets supplied directly in Hostinger environment settings (never committed to Git).
- Verify exact Hostinger MySQL version/privileges, cron quotas, and persistent disk quotas.

## GitHub → Hostinger
1. Repository: `https://github.com/nexeltdigital/nexelt-Purchase-Order-System.git`
   (`main` branch). This source repository contains no `.env`, secrets, dumps or PDFs.
2. Configure Hostinger auto-deploy to track `main`.
3. Set runtime environment variables per `.env.example` (all `REPLACE_WITH_*` values).
   For the owner-approved Hostinger setup use `DOCUMENT_STORAGE_PROVIDER=private-home`.
   The runtime account must own `~/.nexelt-po-documents` with mode 0700 outside the web root
   and deployment directories. On po.nexelt.com this is the default when no provider or
   bucket is configured. The directory must already exist. Files use exclusive creation
   and mode 0600. Keep this directory across deployments and include it in off-site backups.
   S3 installations should keep their existing provider and bucket. Never switch providers
   without verifying all archived files on the destination. `local-private` remains test-only.
4. Build command: `npm ci && npm run build` (`postinstall`/`build` generate Prisma client).
5. Start command: `npm run start` (Node.js service on port 3000).
6. Configure HTTPS, `AUTH_TRUST_HOST=true`, `COOKIE_SECURE=true`, `NEXT_PUBLIC_APP_URL`.

## Database Deployment (approval gate)
1. Create separate MySQL users: runtime (DML only), migration (CI/maintenance), backup
   (read-only), and a separate `nexelt_po_test` database.
2. On staging first, then after verified pre-migration backup and explicit owner approval:
   `npm run db:migrate:deploy` (never `migrate reset` or `db push --force-reset`).
3. Run idempotent bootstrap seed `npx tsx prisma/seed.ts` only with explicit opt-in
   secure admin credentials; it never overwrites or deletes existing data.

## Scheduled Jobs
- Daily 02:00 IST: `npm run cron:backup` (encrypted off-site backup + retention).
- Daily PDF retry: idempotent retry of `FAILED` `DocumentGenerationJob` records via
  `generateRevisionPdf` — never allocates a new number.

## Rollback
Application rollback = redeploy previous known-good commit (no destructive DB rollback).
Schema rollback requires reviewed backward-compatible migration; never drop issued data.
