import { notFound } from "next/navigation";
import { toDateInput } from "@/lib/utils";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, hasPermission, requirePermission, PERMISSIONS } from "@/lib/rbac";
import { PoWizard } from "@/components/po-wizard";

export const dynamic = "force-dynamic";

export default async function NewPurchaseOrderPage({ searchParams }: {
  searchParams: Promise<{ draft?: string; edit?: string }>;
}) {
  const { draft, edit } = await searchParams;
  const requested = edit ?? draft;
  if (requested && !z.uuid().safeParse(requested).success) notFound();

  const ctx = await requirePermission(
    edit ? PERMISSIONS.VIEW : draft ? PERMISSIONS.EDIT_DRAFT : PERMISSIONS.CREATE_PO,
  );
  const po = requested
    ? await prisma.purchaseOrder.findFirst({
        where: edit
          ? { id: edit, status: { in: ["PENDING_APPROVAL", "CHANGES_REQUESTED"] }, softDeletedAt: null, basePoNumber: null }
          : { id: draft, status: "DRAFT", softDeletedAt: null },
        include: { customerPoRef: true, draftItems: { orderBy: { lineNo: "asc" } } },
      })
    : null;
  if (requested && !po) notFound();

  let editMode: "pending" | "changes" | undefined;
  if (edit && po) {
    if (po.status === "PENDING_APPROVAL") {
      if (!hasPermission(ctx, PERMISSIONS.APPROVE_PO)) {
        throw new AuthorizationError(403, "Only a Master Admin may edit a PO pending approval");
      }
      editMode = "pending";
    } else if (po.status === "CHANGES_REQUESTED") {
      if (po.createdById !== ctx.id && !hasPermission(ctx, PERMISSIONS.APPROVE_PO)) {
        throw new AuthorizationError(403, "Only the original creator or a Master Admin may correct this PO");
      }
      editMode = "changes";
    } else {
      notFound();
    }
  }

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
  const permitted = editMode
    ? true // authorization checked above against PO status and creator identity
    : ctx.permissions.has(draft ? PERMISSIONS.EDIT_DRAFT : PERMISSIONS.CREATE_PO);
  return (
    <PoWizard
      key={requested ?? "new"}
      initial={initial}
      editMode={editMode}
      enabled={permitted}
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
