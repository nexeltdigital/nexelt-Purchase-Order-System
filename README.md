# Nexelt — Automatic Purchase Order Management System

Production-grade Purchase Order (PO) management system for
**Nexelt Digital Private Limited**, built with Next.js 16 (App Router),
TypeScript (strict), Tailwind CSS, shadcn/ui, Lucide, MySQL, Prisma, Auth.js,
Zod, React Hook Form, Decimal.js, and server-side PDF generation.

Primary purpose: software licensing, cloud subscriptions, renewals,
customer PO references, and distributor POs — **not** a general ERP.

> **Current status: Phases 01–03 implemented (code, migrations, PDFs, tests); awaiting
> staging/production deployment approvals.** No database has been created or modified.
> Unit tests (23/23), TypeScript, ESLint, Prisma validate/generate and Next.js build pass;
> integration tests, staging migration, isolated restore test, and Hostinger deployment
> are pending infrastructure/credentials. See `docs/PHASE-STATUS.md`.

## Non-Negotiable Principles

- Automatic, concurrency-safe PO numbering with immutable issued snapshots.
- Server-side decimal financial calculations (no floating point).
- Permanent preservation of issued POs, PDFs, customer documents, and audit logs.
- Zero destructive application or deployment workflows.
- Off-site, verified, encrypted disaster recovery.
- Safe GitHub → Hostinger Business auto-deployment.

## Reference Document

`docs/reference/Purchase order generator.pdf` (verbatim copy of the supplied
`Purchase order generator.pdf`), extracted in
`docs/reference/REFERENCE-EXTRACT.md` and analyzed in
`docs/reference/REFERENCE-ANALYSIS.md`.

## Documentation Index

| Document | Contents |
| --- | --- |
| `AGENTS.md` | Mandatory production data protection rules for all agents |
| `docs/SRS.md` | Software requirements specification |
| `docs/ARCHITECTURE.md` | Architecture, stack verification, hosting topology |
| `docs/DATABASE.md` | Normalized data model, constraints, indexes |
| `docs/REFERENCE-ANALYSIS.md` | Template field inventory, discrepancies, ambiguities |
| `docs/PO-NUMBERING.md` | Numbering engine, concurrency, rollover, migration |
| `docs/PO-WORKFLOW.md` | Customer-to-distributor workflow, approvals, revisions |
| `docs/SECURITY.md` | Authentication, RBAC, hardening, DB account protection |
| `docs/BACKUP-RECOVERY.md` | Off-site backup, retention, RPO/RTO, restore testing |
| `docs/HOSTINGER-DEPLOYMENT.md` | GitHub CI, Hostinger deployment, cron, rollback |
| `docs/TESTING.md` | Automated test strategy and coverage matrix |
| `docs/PRODUCTION-SAFETY.md` | Prohibited operations and approval gates |
| `docs/PHASE-STATUS.md` | Phase status, open approvals, blockers |
| `.env.example` | Environment variable reference (no secrets) |

## Local Environment Verified in Phase 01

- Node.js `v22.18.0`, npm `11.13.0`, Git `2.47.1.windows.1`
- Next.js 16 requires Node.js >= `20.9.0`, TypeScript >= `5.1.0`
- Prisma 7 requires Node.js `^20.19.0 || ^22.12.0 || ^24.0.0`, TypeScript >= `5.4`
- Hostinger Business supports Node.js 18/20/22/24 (22 default), MySQL, GitHub
  auto-deploy, and Node.js cron jobs (details in `docs/HOSTINGER-DEPLOYMENT.md`)

Hosting-specific verification (actual MySQL version, DB privileges, cron
quotas, persistent storage, off-site destination) is pending owner/hosting
access and is tracked in `docs/ARCHITECTURE.md` and `docs/PHASE-STATUS.md`.
