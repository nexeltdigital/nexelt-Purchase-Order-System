import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { cancelPo } from "@/lib/po-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.CANCEL_PO);
    const { id } = await context.params;
    const { reason } = await request.json();
    const po = await cancelPo(ctx, id, String(reason ?? ""));
    return NextResponse.json({ id: po.id, status: po.status, cancelReason: po.cancelReason });
  } catch (error) {
    return apiError(error);
  }
}
