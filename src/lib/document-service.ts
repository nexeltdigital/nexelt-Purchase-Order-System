import { prisma } from "@/lib/prisma";
import { getRevisionSnapshot } from "@/lib/po-service";
import { renderPoPdf } from "@/lib/pdf/po-pdf";
import { getPrivateObject, putPrivateObject, verifyChecksum } from "@/lib/storage";
import { logAudit } from "@/lib/audit";
import type { AuthContext } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/rbac";
import { validateUpload } from "@/lib/upload-validation";

export { validateUpload };

/** Generate a revision PDF idempotently. Never allocates a number or re-issues a PO. */
export async function generateRevisionPdf(revisionId: string, actorId?: string) {
  const existing = await prisma.purchaseOrderDocument.findUnique({ where: { revisionId } });
  if (existing?.status === "READY") return existing;

  const revision = await prisma.purchaseOrderRevision.findUnique({ where: { id: revisionId } });
  if (!revision) throw new Error("Revision not found");
  const snapshot = await getRevisionSnapshot(revisionId);
  if (!snapshot) throw new Error("Revision snapshot unavailable");

  let job = await prisma.documentGenerationJob.findFirst({
    where: { revisionId }, orderBy: { createdAt: "desc" },
  });
  if (!job) {
    job = await prisma.documentGenerationJob.create({
      data: { poId: revision.purchaseOrderId, revisionId, status: "PENDING", attempts: 1 },
    });
  } else {
    job = await prisma.documentGenerationJob.update({
      where: { id: job.id },
      data: { status: "PENDING", attempts: { increment: 1 }, lastError: null },
    });
  }

  try {
    let logoBuffer: Buffer | null = null;
    if (snapshot.company.logoStorageKey) {
      try {
        logoBuffer = await getPrivateObject({ key: snapshot.company.logoStorageKey });
      } catch {
        logoBuffer = null;
      }
    }
    const pdf = await renderPoPdf(snapshot, { logoBuffer });
    const filename = `${snapshot.poNumber.replace(/[^A-Za-z0-9_-]/g, "_")}_${revision.revisionLabel.replace(/\s+/g, "")}.pdf`;
    const key = `po/${revision.purchaseOrderId}/${revision.revisionLabel.replace(/\s+/g, "")}/${filename}`;
    const stored = await putPrivateObject({ key, body: pdf, contentType: "application/pdf" });

    const doc = existing
      ? await prisma.purchaseOrderDocument.update({
          where: { id: existing.id },
          data: {
            status: "READY", storageKey: stored.key, filename, byteSize: stored.byteSize,
            sha256: stored.sha256, attempts: { increment: 1 }, lastError: null, generatedAt: new Date(),
          },
        })
      : await prisma.purchaseOrderDocument.create({
          data: {
            purchaseOrderId: revision.purchaseOrderId, revisionId, kind: "ISSUED_PDF",
            status: "READY", storageKey: stored.key, filename, byteSize: stored.byteSize,
            sha256: stored.sha256, templateVersion: revision.templateVersion, generatedAt: new Date(),
          },
        });
    await prisma.documentGenerationJob.update({ where: { id: job.id }, data: { status: "READY" } });
    await logAudit({ actorId: actorId ?? null, action: "PO_PDF_GENERATED", entityType: "PurchaseOrderDocument", entityId: doc.id, newValues: { revisionId, sha256: stored.sha256, byteSize: stored.byteSize } });
    return doc;
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "PDF generation failed";
    await prisma.documentGenerationJob.update({ where: { id: job.id }, data: { status: "FAILED", lastError: message } });
    if (existing) {
      await prisma.purchaseOrderDocument.update({ where: { id: existing.id }, data: { status: "FAILED", lastError: message, attempts: { increment: 1 } } });
    } else {
      await prisma.purchaseOrderDocument.create({
        data: {
          purchaseOrderId: revision.purchaseOrderId, revisionId, kind: "ISSUED_PDF", status: "FAILED",
          storageKey: `pending/${revisionId}.pdf`, filename: `${revision.poNumber}.pdf`,
          byteSize: 0, sha256: "0".repeat(64), templateVersion: revision.templateVersion, lastError: message,
        },
      });
    }
    await logAudit({ actorId: actorId ?? null, action: "PO_PDF_GENERATION_FAILED", entityType: "PurchaseOrderRevision", entityId: revisionId, newValues: { error: message } });
    throw error;
  }
}

export async function retryPendingDocumentJobs(): Promise<number> {
  const pending = await prisma.documentGenerationJob.findMany({
    where: { status: { in: ["PENDING", "FAILED"] } },
    take: 50,
    orderBy: { createdAt: "asc" },
  });
  let succeeded = 0;
  for (const job of pending) {
    try {
      await generateRevisionPdf(job.revisionId);
      succeeded++;
    } catch {
      // Failure recorded in job + audit; continue with remaining jobs.
    }
  }
  return succeeded;
}

export async function storeAttachment(params: {
  ctx: AuthContext;
  buffer: Buffer;
  declaredMime: string;
  originalFilename: string;
  purchaseOrderId?: string;
  customerPoReferenceId?: string;
  kind: "ORIGINAL_CUSTOMER_PO" | "SUPPORTING_DOCUMENT";
}) {
  const { mimeType, extension } = validateUpload(params.buffer, params.declaredMime);
  const safeName = params.originalFilename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  const key = `attachments/${params.customerPoReferenceId ?? params.purchaseOrderId ?? "unlinked"}/${crypto.randomUUID()}.${extension}`;
  const stored = await putPrivateObject({ key, body: params.buffer, contentType: mimeType });
  const doc = await prisma.documentAttachment.create({
    data: {
      purchaseOrderId: params.purchaseOrderId ?? null,
      customerPoReferenceId: params.customerPoReferenceId ?? null,
      kind: params.kind,
      storageKey: stored.key,
      originalFilename: safeName,
      mimeType,
      byteSize: stored.byteSize,
      sha256: stored.sha256,
      uploadedById: params.ctx.id,
    },
  });
  await logAudit({ actorId: params.ctx.id, action: "DOCUMENT_UPLOADED", entityType: "DocumentAttachment", entityId: doc.id, newValues: { kind: params.kind, sha256: stored.sha256, byteSize: stored.byteSize } });
  return doc;
}

/** Authorized download with checksum verification and audit entry. */
export async function downloadIssuedPdf(ctx: AuthContext, documentId: string) {
  if (!ctx.permissions.has(PERMISSIONS.DOWNLOAD_DOCUMENT)) {
    throw new Error("Not authorized to download documents");
  }
  const doc = await prisma.purchaseOrderDocument.findUnique({
    where: { id: documentId },
    include: { purchaseOrder: { select: { customerId: true, vendorId: true } } },
  });
  if (!doc || doc.status !== "READY") throw new Error("Document unavailable");
  const buffer = await getPrivateObject({ key: doc.storageKey });
  if (!verifyChecksum(buffer, doc.sha256)) throw new Error("Document integrity check failed");
  await logAudit({ actorId: ctx.id, action: "PO_PDF_DOWNLOADED", entityType: "PurchaseOrderDocument", entityId: doc.id });
  return { buffer, filename: doc.filename };
}

export async function downloadAttachment(ctx: AuthContext, attachmentId: string) {
  if (!ctx.permissions.has(PERMISSIONS.DOWNLOAD_DOCUMENT)) {
    throw new Error("Not authorized to download documents");
  }
  const doc = await prisma.documentAttachment.findUnique({ where: { id: attachmentId } });
  if (!doc) throw new Error("Attachment unavailable");
  const buffer = await getPrivateObject({ key: doc.storageKey });
  if (!verifyChecksum(buffer, doc.sha256)) throw new Error("Attachment integrity check failed");
  await logAudit({ actorId: ctx.id, action: "ATTACHMENT_DOWNLOADED", entityType: "DocumentAttachment", entityId: doc.id });
  return { buffer, filename: doc.originalFilename, mimeType: doc.mimeType };
}
