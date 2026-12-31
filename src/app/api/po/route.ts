import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { createDraftPo } from "@/lib/po-service";
import { logAudit, requestMeta } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission(PERMISSIONS.VIEW);
    const sp = new URL(request.url).searchParams;
    const where: Prisma.PurchaseOrderWhereInput = { softDeletedAt: null };
    if (sp.get("status")) where.status = sp.get("status") as never;
    if (sp.get("poType")) where.poType = sp.get("poType") as never;
    if (sp.get("customerId")) where.customerId = sp.get("customerId")!;
    if (sp.get("vendorId")) where.vendorId = sp.get("vendorId")!;
    if (sp.get("q")) {
      const q = sp.get("q")!;
      where.OR = [
        { basePoNumber: { contains: q } },
        { notes: { contains: q } },
        { customer: { name: { contains: q } } },
        { vendor: { name: { contains: q } } },
        { customerPoRef: { originalPoNumber: { contains: q } } },
      ];
    }
    const from = sp.get("from");
    const to = sp.get("to");
    if (from || to) {
      where.poDate = {
        ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
      };
    }
    const orders = await prisma.purchaseOrder.findMany({
      where, orderBy: { createdAt: "desc" }, take: 200,
      include: {
        customer: { select: { id: true, name: true, gstin: true } },
        vendor: { select: { id: true, name: true, vendorCode: true } },
        customerPoRef: { select: { kind: true, originalPoNumber: true, placeholderPoNumber: true, sourceCode: true } },
        revisions: { select: { id: true, revisionLabel: true, poNumber: true }, orderBy: { revisionNo: "desc" }, take: 3 },
      },
    });
    return NextResponse.json({ items: orders });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.CREATE_PO);
    const body = await request.json();
    const po = await createDraftPo(ctx, body);
    await logAudit({ actorId: ctx.id, action: "API_PO_CREATE", entityType: "PurchaseOrder", entityId: po.id, ...requestMeta(request) });
    return NextResponse.json({ id: po.id, status: po.status }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
