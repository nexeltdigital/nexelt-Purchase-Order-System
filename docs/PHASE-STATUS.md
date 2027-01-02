# Phase Status — Nexelt PO System

> Rules: follow phase order; never fabricate test results or mark incomplete work as
> complete; stop for owner approval on production DB changes, destructive operations,
> production credentials/hosting access, paid external services, or historical-data decisions.

## Phase 01 — Requirements & Reference Analysis (COMPLETE)
- Verbatim 4-page extraction: `docs/reference/REFERENCE-EXTRACT.md`
- Field inventory, sample-total discrepancies, ambiguity register and reversible defaults:
  `docs/reference/REFERENCE-ANALYSIS.md`
- Confirmed both reference formats: `PO-[VND]-[YY]-[NNNNN]` and `INT-[SRC]-[YY]-[NNNNN]`
- Confirmed reference sample math errors (`47,500.45`, `8,550.56`, `56,050.56` vs correct
  `47,500.00`, `8,550.00`, `56,050.00`; words `Fifty-Six Thousand Fifty Rupees Only`).

## Phase 02 — Schema, Migrations & Core Services (COMPLETE, UNAPPLIED)
- `prisma/schema.prisma` validated (`npx prisma validate`), client generated (`npx prisma generate`).
- Reviewed migration SQL: `prisma/migrations/20261231000000_init/migration.sql` and
  `prisma/migrations/20261231000100_immutability_triggers/migration.sql`.
- Restrictive FKs (`ON DELETE RESTRICT`), Decimal(14,2) financial columns, immutable
  snapshot tables, database-level append-only/immutability triggers.
- **Not applied to any database** (no local MySQL available; production migration requires
  staging test, verified pre-migration backup, and owner approval).

## Phase 03 — Application, PDFs, Security, Backup & Tests (IMPLEMENTED, PARTIALLY VERIFIED)
- Next.js 16 App Router application: auth/RBAC, PO wizard, approval workflow, revisions,
  cancellation, master data, reports, admin pages, API routes.
- Server-side PDFKit generator for both reference layouts; private S3/local-private storage;
  idempotent PDF generation with SHA-256 checksums; AES-256-GCM encrypted backups and
  isolated restore script.
- Verification completed on 2026-12-31 (no database connected):
  - `npx prisma validate` — PASS
  - `npx prisma generate` — PASS
  - `npx tsc --noEmit` — PASS
  - `npm run lint` — PASS (0 errors, 22 non-blocking warnings)
  - `npm run test:unit` — PASS (23/23 tests; finance, numbering, PDF content,
    RBAC/CSRF/MIME validation, CSV injection, backup encryption/retention)
  - `npm run build` — PASS (compiled successfully; all 40 app routes collected)
- **Not yet verified**: live DB integration tests, staging migration deployment, PDF visual
  sign-off by owner, isolated off-site restore verification, Hostinger deployment.

## Open Approvals / Blockers (REQUIRED BEFORE GO-LIVE)
1. **Production database credentials & hosting access** — MySQL version/privileges,
   cron quotas, persistent private storage path, separate test database.
2. **Off-site storage (paid external service)** — S3-compatible private bucket for
   issued PDFs/attachments and append-only backup bucket with Object Lock/versioning.
3. **Owner approval for production migration** — staging test + verified pre-migration
   backup + explicit approval before `prisma migrate deploy`.
4. **Isolated restore verification** — backup protection is NOT operational until a
   successful restore into a separate test database is executed and recorded.
5. **Reference ambiguity sign-offs** (reversible defaults recorded in
   `docs/reference/REFERENCE-ANALYSIS.md`): configurable sequence initial start values
   (default 0 → `00001`), Master Admin approval requirement, internal placeholder
   disclosure banner and column mapping, independent distributor/customer line rates.

## Git Repository
- Remote: `https://github.com/nexeltdigital/nexelt-Purchase-Order-System.git` (branch `main`).
- No `.env`, secrets, database dumps, backups, or PDF/customer attachments committed.

## Phase 03 follow-up · 2027-01-01 · Locally verified, production validation pending

See [functional audit](FUNCTIONAL-AUDIT.md) for changes, evidence and outstanding checks. Three migrations passed on isolated MySQL 9.1. TypeScript, ESLint (warnings), 25 unit tests, a MySQL integration test, Chrome workflows and the production build passed locally. The archive migration is pending on production. No production verification, deployment, off-site restore sign-off or push was performed.

## Phase 03 · 2027-01-02 · Company declaration in issued PDFs

New approvals and revisions retain the saved company declaration in the existing company snapshot. Both PDF types print it once at the bottom of the last page. Drafts retain the watermark and omit the approval text. No schema change or backfill is needed.

Isolated checks covered changes through Company Details, both PDF previews and downloads, a three-page order, 300 DPI rendering and archive checksums. TypeScript, the production build and all 27 unit tests passed. Lint reported warnings only. The pre-existing master integration test still submits an unsupported stateCode. The shared test dashboard also encountered a REJECTED status from a different branch, outside this footer change.

## Phase 03 follow-up · 2027-01-02 · Simplified PO forms

The shared PO wizard and revision form no longer request tax treatment, place of supply, customer reference details or auto-renew choices. New internal references use `PO_DEFAULT_REFERENCE_SOURCE=AUTO` by default. The existing sequence allocator still runs at approval. Edits preserve existing reference details and renewal flags.

The server compares the vendor GSTIN for vendor orders or the company GSTIN for internal orders with the end customer GSTIN. Missing or conflicting information leaves GST unsplit while retaining the tax total.

Verified locally against isolated MySQL with TypeScript, lint (warnings only), 32 automated tests and the production build. Chrome checks covered both PO types through issuance and PDF checksum verification, corrections, revisions, duplication, and responsive light and dark layouts. No deployment or production database changes were made.

## Phase 03 follow-up · 2027-01-02 · Vendor discounts, subscription dates and PDF updates

Vendor POs support no discount, a percentage (up to four decimal places) or a fixed INR amount (up to two decimal places). The server distributes the rounded deduction by line value before GST, assigning remaining paise by largest fractional remainder. Internal POs use undiscounted pricing. Each revision retains its financial snapshot. Both forms calculate annual end dates independently per line and retain manual changes. The product form omits billing frequency and default commitment period.

The additive migration `20270102010000_vendor_discount` was applied only to an isolated MySQL test database. All 28 existing orders received zero discount. The 38 prior revision and document comparisons matched, and all 18 PDF file checksums matched after testing. Production requires migration review, staging verification, a verified backup and owner approval before `prisma migrate deploy`.

Local checks passed for TypeScript, production build, 54 automated tests and ESLint (23 warnings). Chrome covered product add/edit, both PO types, discount changes, dates, approval, PDF previews and downloads, and revision retention. Rendered PDFs were checked for both discount modes and internal pricing. No production migration, deployment or push was performed.

## Phase 03 · 2027-01-02 · Integrated PO and PDF changes

Combined discounts and the simplified forms with the saved company declaration.
The discount row is included in final-page layout calculations. Both approved PDF types
retain the declaration from their own snapshot. Drafts retain the watermark only.

The discount migration passed on an isolated restore before owner-approved production
deployment. The existing three orders retained all previous values with no discount.
Both outstanding PDF jobs completed using the original snapshots and owner-approved
private home storage. File checksums and footer text matched. Off-site backup scheduling
and recovery of this storage are separate from the verified migration backup.

TypeScript, 56 tests, production build and Chrome workflows passed. ESLint reported
23 warnings and no errors. Chrome covered both PO types, approvals, downloads,
edits, corrections, revision retention, duplication and product add/edit.
