import { z } from "zod";
import { NextResponse } from "next/server";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { calculateOrder, resolvePoTax } from "@/lib/finance";
import { discountFields, draftItemFields } from "@/lib/validation";

/** Server-side Decimal.js calculation preview; client never performs financial arithmetic. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await requirePermission(PERMISSIONS.VIEW);
    const { items, poType, vendorId, customerId, discountType, discountValue } = z
      .strictObject({
        ...discountFields,
        items: z
          .array(draftItemFields.pick({ quantity: true, unitRate: true, taxRate: true }))
          .min(1)
          .max(100),
        poType: z.enum(["VENDOR", "INTERNAL_PLACEHOLDER"]).optional(),
        vendorId: z.uuid().nullish(),
        customerId: z.uuid().nullish(),
      })
      .parse(await request.json());
    const select = { gstin: true, stateCode: true };
    const [supplier, customer] = await Promise.all([
      poType === "INTERNAL_PLACEHOLDER"
        ? prisma.company.findFirst({ select, orderBy: { updatedAt: "desc" } })
        : vendorId ? prisma.vendor.findUnique({ where: { id: vendorId }, select }) : null,
      customerId ? prisma.customer.findUnique({ where: { id: customerId }, select }) : null,
    ]);
    const { taxTreatment } = resolvePoTax(supplier, customer, items);
    return NextResponse.json(calculateOrder(
      items.map((item) => ({ ...item, taxTreatment })),
      poType === "VENDOR" ? { discountType, discountValue } : undefined,
    ));
  } catch (error) {
    return apiError(error);
  }
}
