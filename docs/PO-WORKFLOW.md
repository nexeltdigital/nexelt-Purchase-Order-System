# PO Workflow

## State Machine
`DRAFT` → `PENDING_APPROVAL` → `APPROVED` (number allocated + immutable snapshot + PDF)
→ optional `REVISION` (`Rev 02`, …) → `CANCELLED` (status only).
`DRAFT` may be soft-deleted with an audit entry; issued POs can never be deleted.

## Customer-to-Distributor Flow
1. **Create draft** (`src/components/po-wizard.tsx`, `POST /api/po`): choose end customer,
   vendor/distributor, and customer PO reference (original customer PO number + attachment,
   or internal placeholder reference `INT-[SRC]-[YY]-[NNNNN]` clearly labelled as a
   placeholder). Add line items with independent distributor purchase rate and customer
   billing rate; server computes all amounts via Decimal.js (`POST /api/po/calculate`).
2. **Submit** (`POST /api/po/[id]/submit`): locks draft for Master Admin approval.
3. **Approve & issue** (`POST /api/po/[id]/approve`): single transaction allocates both
   vendor `PO-[VND]-...` and internal placeholder `INT-[SRC]-...` numbers (when a
   placeholder reference is used), writes `PurchaseOrderRevision` (`Rev 01`) and
   `PurchaseOrderRevisionItem` immutable snapshots, `PurchaseOrderApproval`, audit entry,
   and enqueues PDF generation.
4. **PDF archive** (`src/lib/document-service.ts`): `generateRevisionPdf` is idempotent,
   stores the PDF in private persistent storage with SHA-256 checksum, and records
   `PurchaseOrderDocument`. Failures are retried by cron without re-issuing numbers.
5. **Revision** (`POST /api/po/[id]/revision`): editable copy of latest lines/terms with a
   mandatory reason; creates `Rev 02` under the same `basePoNumber`, preserving `Rev 01`
   and its PDF untouched.
6. **Cancellation** (`POST /api/po/[id]/cancel`): status-based with mandatory reason;
   all numbers, snapshots, PDFs and audit records remain permanently retained.

## Placeholder Distinction (reversible default)
Internal placeholder documents carry the visible banner
`INTERNAL PLACEHOLDER REFERENCE — NOT A CUSTOMER-ISSUED PURCHASE ORDER` and follow the
reference Type B column labels (`BUYER (BILL TO)` = Nexelt,
`VENDOR (SUPPLIER)` = end customer) while keeping separate internal PO values from
vendor PO values. See `docs/reference/REFERENCE-ANALYSIS.md`.
