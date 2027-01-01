# AGENTS.md — Mandatory Rules for All Coding Agents (Nexelt PO System)

> **READ THIS BEFORE ANY EDIT.** These rules override convenience, speed, and
> generic refactoring instincts. Data preservation takes priority over every
> other engineering goal.

## 1. Absolute Production Data Protection Rules

1. **NEVER permanently delete an issued purchase order**, its revisions, its
   immutable snapshots, its archived PDF artifacts, its attachments, or its
   audit records — through UI, API, Server Actions, scripts, migrations, cron
   jobs, seed scripts, or deployment hooks.
2. **NEVER implement hard-delete endpoints** for issued POs, PO revisions,
   documents, or audit logs. Cancellation is status-based only.
3. **NEVER modify an issued PO number, issued PO snapshot, or archived PDF.**
   Corrections require a new revision (`Rev 02`, …) that preserves the original
   revision and its PDF untouched, with the original base PO number retained.
4. **NEVER use cascading deletes** (`ON DELETE CASCADE`) on issued POs,
   revisions, documents, attachments, or audit logs. Use restrictive relations
   (`ON DELETE RESTRICT`) and soft-delete/deactivation for master data.
5. **NEVER modify historical issued documents when master data changes**
   (company, customer, vendor, product, pricing, template version). Issued
   snapshots are self-contained and immutable.
6. **NEVER edit or delete audit logs** through application interfaces. Audit
   logging is append-only.
7. **Drafts may be soft-deleted only** with a recorded audit entry; soft-deleted
   draft records remain recoverable.
8. **NEVER reuse a cancelled or previously issued PO number**, and never
   allocate official numbers from row counts or frontend code.

## 2. Database & Migration Rules

9. **NEVER run destructive commands against production**:
   `prisma migrate reset`, `prisma db push --force-reset`,
   `prisma db push --accept-data-loss`, `DROP DATABASE`, `DROP TABLE`,
   `TRUNCATE`, unrestricted `DELETE`, destructive seeding.
10. Production schema changes require: reviewed migration SQL → staging test →
    verified pre-migration backup → explicit owner approval → `prisma migrate deploy`
    only. Prefer backward-compatible expand-and-contract migrations.
11. Automated tests must run against a **separate test database**, never
    production. Verify `DATABASE_URL` points to test before running any test.
12. Never commit `.env`, credentials, secrets, database dumps, backups, private
    PDFs, or customer attachments to Git.

## 3. Financial & Document Integrity Rules

13. All financial arithmetic is performed **server-side with decimal
    arithmetic** (Decimal.js / MySQL `DECIMAL`), never JS floats. No manual
    override of calculated totals without a separately authorized, audited
    adjustment workflow.
14. Official PO numbers are allocated **server-side inside the same transaction**
    that persists the immutable issued snapshot. PDF generation failures must
    preserve the number and snapshot and retry idempotently — never re-issue.
15. Every issued revision must have its own permanently retained PDF artifact
    with SHA-256 checksum in private persistent storage. Never store issued
    PDFs in `public/` or temporary deployment directories.
16. Never claim backup protection is operational until a successful isolated
    restore test has been completed and recorded.

## 4. Security Rules

17. Enforce server-side authorization (RBAC) on every route/action; never rely
    on UI hiding. Prevent IDOR by checking ownership/scope on entity access.
18. Validate all input with Zod; parameterize queries via Prisma; protect
    against mass assignment by explicit field allowlists.
19. Redact passwords, tokens, and secrets in logs; never surface raw stack
    traces or environment variables.

## 5. Phase 01 Boundary

20. Phase 01 is **documentation and requirements analysis only**. Do not create
    or modify a production database, do not scaffold application code, and do
    not proceed to implementation until the open approvals in
    `docs/PHASE-STATUS.md` are resolved.

## 6. Working Rules for Every Phase

- Inspect existing files, Git status (if initialized), `package.json`, and
  schema before modifying anything. Preserve existing/uncommitted work.
- Follow the phase order in `docs/PHASE-STATUS.md`.
- For each phase: define objectives → inspect → implement → test → fix →
  update docs → report completed work → report unresolved limitations →
  record phase status.
- Never fabricate test results or mark incomplete functionality as complete.
- Stop and ask for approval on: genuinely ambiguous business requirements,
  production DB changes, destructive operations, external paid services,
  production credentials/hosting access, or decisions affecting historical
  data integrity.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
