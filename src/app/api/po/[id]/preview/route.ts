import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, pdfResponse } from "@/lib/api";
import { renderPoPdf } from "@/lib/pdf/po-pdf";
import { companyToSnapshotDraft, draftToPreviewSnapshot } from "@/lib/preview";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(PERMISSIONS.VIEW);
    const { id } = await context.params;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { customer: true, vendor: true, customerPoRef: true, draftItems: { orderBy: { lineNo: "asc" } } },
    });
    if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    const company = await prisma.company.findFirstOrThrow({ orderBy: { updatedAt: "desc" } });
    const snapshot = draftToPreviewSnapshot(po, companyToSnapshotDraft(company));
    const pdf = await renderPoPdf(snapshot, { isDraftPreview: true });
    return pdfResponse(pdf, `DRAFT_${po.basePoNumber ?? po.id}.pdf`, true);
  } catch (error) {
    return apiError(error);
  }
}
