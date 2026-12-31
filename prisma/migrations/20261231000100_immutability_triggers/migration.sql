-- Database-level permanent data protection (MySQL 5.7+/8.0+).
-- These triggers enforce append-only semantics even if application code changes.
-- Runtime DB account only needs normal DML; triggers execute with definer rights.

DROP TRIGGER IF EXISTS trg_po_no_delete;
CREATE TRIGGER trg_po_no_delete BEFORE DELETE ON PurchaseOrder
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PurchaseOrder records are permanent; use status-based cancellation or draft soft-delete';

DROP TRIGGER IF EXISTS trg_po_revision_no_update;
CREATE TRIGGER trg_po_revision_no_update BEFORE UPDATE ON PurchaseOrderRevision
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Issued PO revisions are immutable; create a new revision instead';

DROP TRIGGER IF EXISTS trg_po_revision_no_delete;
CREATE TRIGGER trg_po_revision_no_delete BEFORE DELETE ON PurchaseOrderRevision
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Issued PO revisions are permanent and cannot be deleted';

DROP TRIGGER IF EXISTS trg_po_revision_item_no_update;
CREATE TRIGGER trg_po_revision_item_no_update BEFORE UPDATE ON PurchaseOrderRevisionItem
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Issued PO revision items are immutable';

DROP TRIGGER IF EXISTS trg_po_revision_item_no_delete;
CREATE TRIGGER trg_po_revision_item_no_delete BEFORE DELETE ON PurchaseOrderRevisionItem
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Issued PO revision items are permanent';

DROP TRIGGER IF EXISTS trg_audit_no_update;
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON AuditLog
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AuditLog is append-only';

DROP TRIGGER IF EXISTS trg_audit_no_delete;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON AuditLog
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AuditLog is append-only';

DROP TRIGGER IF EXISTS trg_document_no_delete;
CREATE TRIGGER trg_document_no_delete BEFORE DELETE ON PurchaseOrderDocument
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Archived PO PDF records are permanent';

DROP TRIGGER IF EXISTS trg_document_immutable_fields;
CREATE TRIGGER trg_document_immutable_fields BEFORE UPDATE ON PurchaseOrderDocument
FOR EACH ROW
BEGIN
  IF OLD.storageKey <> NEW.storageKey OR OLD.sha256 <> NEW.sha256 OR OLD.revisionId <> NEW.revisionId OR OLD.purchaseOrderId <> NEW.purchaseOrderId THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Archived PO PDF storage key and checksum cannot be changed';
  END IF;
END;

DROP TRIGGER IF EXISTS trg_attachment_no_delete;
CREATE TRIGGER trg_attachment_no_delete BEFORE DELETE ON DocumentAttachment
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Document attachments are permanent';

DROP TRIGGER IF EXISTS trg_approval_no_delete;
CREATE TRIGGER trg_approval_no_delete BEFORE DELETE ON PurchaseOrderApproval
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Approval history is permanent';

DROP TRIGGER IF EXISTS trg_sequence_no_delete;
CREATE TRIGGER trg_sequence_no_delete BEFORE DELETE ON NumberSequence
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PO number sequences are permanent; never reset or delete counters';
