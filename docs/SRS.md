# Software Requirements Specification (SRS)

## Purpose
Automate creation, approval, numbering, PDF archiving, and reporting of purchase orders
for **Nexelt Digital Private Limited** (software licensing, cloud subscriptions, renewals,
customer PO references, distributor POs). Not a general ERP.

## Functional Requirements
| ID | Requirement | Implementation |
| --- | --- | --- |
| FR-01 | Two reference PO formats | `PO-[VND]-[YY]-[NNNNN]` vendor PO; `INT-[SRC]-[YY]-[NNNNN]` internal placeholder PO (`SRC` = EMAIL / REN / SO / configurable) |
| FR-02 | Global yearly monotonic sequence per family | `NumberSequence` atomic `UPDATE`, Asia/Kolkata calendar year, independent families, configurable start value (default 0 → `00001`) |
| FR-03 | Draft creation & editing | PO wizard with customer, vendor/distributor, customer PO reference (original or placeholder), line items, independent distributor/customer rates, terms |
| FR-04 | Server-side decimal financials | `src/lib/finance.ts` Decimal.js HALF_UP, Indian grouping, GST treatment (IGST / CGST+SGST / GST / zero-rated), amount in words |
| FR-05 | Approval & official issuance | Master Admin approval allocates both family numbers in one DB transaction, stores immutable snapshots, generates archived PDF idempotently |
| FR-06 | Immutable revisions | New revision (`Rev 02`, ...) preserves original revision, PDF, snapshot, base PO number |
| FR-07 | Status-based cancellation | Reason + timestamp; number, revisions, PDFs and audit logs preserved |
| FR-08 | Draft soft-delete only | Audit entry recorded; draft remains recoverable |
| FR-09 | PDF fidelity | Both Type A and Type B templates with all reference sections/labels, corrected sample totals, draft watermark, placeholder disclosure banner, approval footer |
| FR-10 | Private document storage | S3-compatible private bucket (dev/test `local-private` driver), SHA-256 checksums, never `public/` or temp |
| FR-11 | Attachments | PDF/JPEG/PNG only, MIME + magic-byte validation, max 10 MB, checksum verified |
| FR-12 | Master data management | Customers, vendors/distributors, products/SKUs; changes never alter issued snapshots |
| FR-13 | Reports & export | Vendor/customer/monthly/yearly/GST/internal/cancelled/revision registers; CSV + XLSX with formula-injection sanitization |
| FR-14 | Users, RBAC & audit | `MASTER_ADMIN`, `PO_STAFF`, `VIEWER`; server-side permission checks on every route/action; append-only redacted audit log |
| FR-15 | Backup & recovery | Daily 02:00 IST encrypted off-site backup, 30 daily / 12 weekly / 12 monthly retention, isolated restore script |

## Non-Functional Requirements
- **Integrity**: Decimal arithmetic server-side only; immutable snapshots + DB triggers.
- **Security**: Auth.js v5 credentials (bcryptjs) + optional TOTP, CSRF Origin=Host, Zod
  validation, Prisma parameterized queries, explicit field allowlists, security headers.
- **Availability**: deployment via GitHub → Hostinger Business; backups off-host.
- **Auditability**: append-only audit log with actor, action, entity, timestamp, redacted payload.
- **Timezone / currency**: `Asia/Kolkata`, `INR`.

## Out of Scope
General ledger, inventory/warehouse management, payroll, multi-company ERP accounting,
tax filing automation, customer self-service portal.
