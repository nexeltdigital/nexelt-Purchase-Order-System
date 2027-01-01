import { notFound } from "next/navigation";
import { toDateInput } from "@/lib/utils";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { PoWizard } from "@/components/po-wizard";

export const dynamic = "force-dynamic";

export default async function NewPurchaseOrderPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft } = await searchParams;
  const ctx = await requirePermission(draft ? PERMISSIONS.EDIT_DRAFT : PERMISSIONS.CREATE_PO);
  if (draft && !z.uuid().safeParse(draft).success) notFound();
  const po = draft
    ? await prisma.purchaseOrder.findFirst({
        where: { id: draft, status: "DRAFT", softDeletedAt: null },
        include: { customerPoRef: true, draftItems: { orderBy: { lineNo: "asc" } } },
      })
    : null;
  if (draft && !po) notFound();
  const initial = po
    ? {
        id: po.id,
        poType: po.poType,
        customerId: po.customerId,
        vendorId: po.vendorId ?? "",
        availability: po.customerPoRef?.kind ?? ("PLACEHOLDER" as const),
        originalPoNumber: po.customerPoRef?.originalPoNumber ?? "",
        originalPoDate: toDateInput(po.customerPoRef?.originalPoDate),
        placeholderSource: po.customerPoRef?.sourceCode ?? "EMAIL",
        sourceReference: po.sourceReference ?? "",
        poDate: toDateInput(po.poDate),
        deliveryDue: toDateInput(po.deliveryDue),
        paymentTerms: po.paymentTerms ?? "Net 30",
        currency: po.currency,
        servicePlatform: po.servicePlatform ?? "",
        tenantAccountId: po.tenantAccountId ?? "",
        orderAction: po.orderAction ?? "",
        domain: po.domain ?? "",
        taxTreatment: po.taxTreatment ?? "",
        placeOfSupplyStateCode: po.placeOfSupplyStateCode ?? "",
        notes: po.notes ?? "",
        items: po.draftItems.map((i) => ({
          lineNo: i.lineNo,
          description: i.description,
          sku: i.sku ?? "",
          quantity: i.quantity.toString(),
          unit: i.unit,
          unitRate: i.unitRate.toString(),
          taxRate: i.taxRate.toString(),
          subscriptionStartDate: toDateInput(i.subscriptionStartDate),
          subscriptionEndDate: toDateInput(i.subscriptionEndDate),
          subscriptionTerm: i.subscriptionTerm ?? "",
          autoRenew: i.autoRenew,
        })),
      }
    : undefined;
  const [customers, vendors, products, orderActions] = await Promise.all([
    prisma.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.orderAction.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  return (
    <PoWizard
      key={draft ?? "new"}
      initial={initial}
      enabled={ctx.permissions.has(draft ? PERMISSIONS.EDIT_DRAFT : PERMISSIONS.CREATE_PO)}
      customers={customers.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: [c.gstin, c.stateCode ? `State ${c.stateCode}` : null].filter(Boolean).join(" · "),
        gstin: c.gstin,
        stateCode: c.stateCode,
        tenantAccountId: c.tenantAccountId,
        domain: c.domain,
      }))}
      vendors={vendors.map((v) => ({
        value: v.id,
        label: v.name,
        sublabel: [v.gstin, v.stateCode ? `State ${v.stateCode}` : null].filter(Boolean).join(" · "),
        gstin: v.gstin,
        stateCode: v.stateCode,
      }))}
      products={products.map((p) => ({
        value: p.sku,
        label: p.name,
        sublabel: `${p.sku} · ${p.defaultPurchaseRate.toString()} · ${p.defaultGstRate.toString()}%`,
        sku: p.sku,
        unit: p.defaultUnit,
        rate: p.defaultPurchaseRate.toString(),
        taxRate: p.defaultGstRate.toString(),
        platform: p.servicePlatform,
      }))}
      orderActions={orderActions.map((a) => ({ value: a.code, label: a.label }))}
    />
  );
}
