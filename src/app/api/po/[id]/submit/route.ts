import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { submitPo } from "@/lib/po-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.SUBMIT_PO);
    const { id } = await context.params;
    const po = await submitPo(ctx, id);
    return NextResponse.json({ id: po.id, status: po.status });
  } catch (error) {
    return apiError(error);
  }
}
