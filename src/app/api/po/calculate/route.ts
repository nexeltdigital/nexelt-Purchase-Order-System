import { z } from "zod";
import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { calculateOrder } from "@/lib/finance";
import { draftItemFields } from "@/lib/validation";

/** Server-side Decimal.js calculation preview; client never performs financial arithmetic. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePermission(PERMISSIONS.VIEW);
    const { items, taxTreatment } = z
      .strictObject({
        items: z
          .array(draftItemFields.pick({ quantity: true, unitRate: true, taxRate: true }))
          .min(1)
          .max(100),
        taxTreatment: z.enum(["IGST", "CGST_SGST", "GST", "ZERO_RATED"]).optional(),
      })
      .parse(await request.json());
    return NextResponse.json(calculateOrder(items.map((item) => ({ ...item, taxTreatment }))));
  } catch (error) {
    return apiError(error);
  }
}
