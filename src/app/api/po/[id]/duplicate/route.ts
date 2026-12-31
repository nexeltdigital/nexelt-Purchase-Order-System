import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { duplicatePo } from "@/lib/po-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.CREATE_PO);
    const { id } = await context.params;
    const po = await duplicatePo(ctx, id);
    return NextResponse.json({ id: po.id, status: po.status }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
