import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { reviewReasonSchema } from "@/lib/validation";
import { requestChangesPo } from "@/lib/po-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.APPROVE_PO);
    const { id } = await context.params;
    const { reason } = reviewReasonSchema.parse(await request.json());
    const po = await requestChangesPo(ctx, id, reason);
    return NextResponse.json({ id: po.id, status: po.status });
  } catch (error) {
    return apiError(error);
  }
}
