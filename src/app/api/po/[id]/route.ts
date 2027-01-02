import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import {
  softDeleteDraft,
  updateChangesRequestedPo,
  updateDraftPo,
  updatePendingPo,
} from "@/lib/po-service";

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
    if (!po || po.softDeletedAt) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    return NextResponse.json({ po });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.VIEW);
    const { id } = await context.params;
    const po = await prisma.purchaseOrder.findUnique({ where: { id }, select: { status: true, softDeletedAt: true } });
    if (!po || po.softDeletedAt) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
    const body = await request.json();
    const updated = po.status === "DRAFT"
      ? await updateDraftPo(ctx, id, body)
      : po.status === "PENDING_APPROVAL"
        ? await updatePendingPo(ctx, id, body)
        : po.status === "CHANGES_REQUESTED"
          ? await updateChangesRequestedPo(ctx, id, body)
          : null;
    if (!updated) {
      return NextResponse.json(
        { error: "Only drafts, pending approval POs, and POs with requested changes can be edited; issued POs require a revision" },
        { status: 409 },
      );
    }
    return NextResponse.json({ id: updated.id, status: updated.status });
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
