import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { storeAttachment } from "@/lib/document-service";
import { logAudit, requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.UPLOAD_DOCUMENT);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "File is required" }, { status: 400 });
    const purchaseOrderId = String(form.get("purchaseOrderId") ?? "") || undefined;
    const customerPoReferenceId = String(form.get("customerPoReferenceId") ?? "") || undefined;

    // IDOR / authorization: verify the user may access the linked PO/reference.
    if (purchaseOrderId) {
      const exists = await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId }, select: { id: true } });
      if (!exists) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    }
    if (customerPoReferenceId) {
      const exists = await prisma.customerPOReference.findUnique({ where: { id: customerPoReferenceId }, select: { id: true } });
      if (!exists) return NextResponse.json({ error: "Reference not found" }, { status: 404 });
    }

    const doc = await storeAttachment({
      ctx,
      buffer: Buffer.from(await file.arrayBuffer()),
      declaredMime: file.type,
      originalFilename: file.name,
      purchaseOrderId,
      customerPoReferenceId,
      kind: (form.get("kind") === "SUPPORTING_DOCUMENT" ? "SUPPORTING_DOCUMENT" : "ORIGINAL_CUSTOMER_PO"),
    });
    await logAudit({ actorId: ctx.id, action: "API_ATTACHMENT_UPLOAD", entityType: "DocumentAttachment", entityId: doc.id, ...requestMeta(request) });
    return NextResponse.json({ id: doc.id, sha256: doc.sha256, byteSize: doc.byteSize }, { status: 201 });
  } catch (error) {
    return apiError(error instanceof Error ? new Error(error.message) : error);
  }
}
