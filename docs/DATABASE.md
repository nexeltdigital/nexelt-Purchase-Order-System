# Database Design

Schema: `prisma/schema.prisma`. Migration SQL:
`prisma/migrations/20261231000000_init/migration.sql`,
`prisma/migrations/20261231000100_immutability_triggers/migration.sql`.

## Table Groups
- **Identity & access**: `User`, `Role`, `Permission`, `UserRole`, `RolePermission`,
  `LoginThrottle`, `SystemSetting`
- **Master data**: `Company`, `Customer`, `Vendor`, `Product`, `OrderAction`
- **References & drafts**: `CustomerPOReference`, `PurchaseOrder`, `PurchaseOrderDraftItem`,
  `DocumentAttachment`
- **Issued immutable records**: `NumberSequence`, `PurchaseOrderRevision`,
  `PurchaseOrderRevisionItem`, `PurchaseOrderDocument`, `PurchaseOrderApproval`
- **Operations**: `DocumentGenerationJob`, `BackupRun`, `AuditLog`

## Integrity Rules
- All monetary columns use `DECIMAL(14,2)`; quantities/rates stored as decimal strings
  and computed with Decimal.js on the server.
- `PurchaseOrder.basePoNumber` is unique and retained across all revisions;
  `PurchaseOrderRevision.poNumber` is non-unique (same base number for `Rev 01`, `Rev 02`, …).
- All relations to issued POs, revisions, documents, attachments and audit logs use
  `ON DELETE RESTRICT` — no cascading deletes.
- Database triggers in `20261231000100_immutability_triggers` block UPDATE/DELETE on
  issued revision snapshots, revision items, and audit logs, and block DELETE on
  issued PO documents and archived issuance records.
- Master data uses soft deactivation (`isActive = false`), never physical deletion.

## Migration Policy
Expand-and-contract, backward-compatible. Reviewed SQL → staging test → verified
pre-migration backup → explicit owner approval → `prisma migrate deploy`.
No migrations have been applied yet (no database available during development).
