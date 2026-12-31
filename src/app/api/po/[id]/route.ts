import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { softDeleteDraft, updateDraftPo } from "@/lib/po-service";
import { requestMeta } from "@/lib/audit";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(PERMISSIONS.VIEW);
    const { id } = await context.params;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        customer: true, vendor: true, customerPoRef: { include: { attachments: true } },
        draftItems: { orderBy: { lineNo: "asc" } },
        revisions: { orderBy: { revisionNo: "desc" }, include: { items: { orderBy: { lineNo: "asc" } }, document: true, approvals: true } },
        approvals: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true, email: true } } } },
        attachments: true,
      },
    });
    if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    return NextResponse.json({ po });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.EDIT_DRAFT);
    const { id } = await context.params;
    const po = await updateDraftPo(ctx, id, await request.json());
    await requestMeta(request);
    return NextResponse.json({ id: po.id, status: po.status });
  } catch (error) {
    return apiError(error);
  }
}

/** DRAFT soft-delete only. Issued POs always return 403; no hard-delete exists. */
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.EDIT_DRAFT);
    const { id } = await context.params;
    const po = await softDeleteDraft(ctx, id);
    return NextResponse.json({ id: po.id, softDeletedAt: po.softDeletedAt });
  } catch (error) {
    return apiError(error);
  }
}
