-- Non-destructive additive enum extension for the PO approval review workflow.
-- New values are appended at the end so existing ENUM ordinals remain unchanged.
-- No columns, rows, snapshots, revisions, PDFs, attachments or audit logs are modified or deleted.

ALTER TABLE `PurchaseOrder`
  MODIFY `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CANCELLED', 'CHANGES_REQUESTED', 'REJECTED')
  NOT NULL DEFAULT 'DRAFT';

ALTER TABLE `PurchaseOrderApproval`
  MODIFY `action` ENUM('SUBMIT', 'APPROVE', 'CANCEL', 'REVISE', 'ISSUE', 'REQUEST_CHANGES', 'REJECT', 'RESUBMIT', 'ADMIN_EDIT', 'CREATOR_EDIT')
  NOT NULL;
