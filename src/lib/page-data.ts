import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { PoRow } from "@/components/po-table";
import { formatPoDate } from "@/lib/utils";

export async function loadPoRows(where: Prisma.PurchaseOrderWhereInput = {}): Promise<PoRow[]> {
  const rows = await prisma.purchaseOrder.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      customer: { select: { name: true } },
      vendor: { select: { name: true } },
      customerPoRef: { select: { kind: true, originalPoNumber: true, placeholderPoNumber: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id, poType: r.poType, status: r.status, basePoNumber: r.basePoNumber,
    poDate: r.poDate ? formatPoDate(r.poDate) : null,
    grandTotal: r.grandTotal.toString(),
    customer: r.customer, vendor: r.vendor,
    customerPoRef: r.customerPoRef,
    currentRevisionNo: r.currentRevisionNo,
  }));
}
