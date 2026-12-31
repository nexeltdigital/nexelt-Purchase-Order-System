import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { calculateOrder } from "@/lib/finance";
import { draftItemSchema } from "@/lib/validation";

/** Server-side Decimal.js calculation preview; client never performs financial arithmetic. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePermission(PERMISSIONS.VIEW);
    const body = await request.json();
    const items = (Array.isArray(body.items) ? body.items : []).map((i: unknown) => draftItemSchema.parse(i as never));
    const result = calculateOrder(items.map((i: (typeof items)[number]) => ({
      quantity: i.quantity, unitRate: i.unitRate, taxRate: i.taxRate,
      taxTreatment: body.taxTreatment ?? undefined,
    })));
    return NextResponse.json(result);
  } catch (error) {
    return apiError(error);
  }
}
