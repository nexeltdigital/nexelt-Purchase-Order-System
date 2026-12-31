import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { PoWizard } from "@/components/po-wizard";

export const dynamic = "force-dynamic";

export default async function NewPurchaseOrderPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const [customers, vendors, products, orderActions] = await Promise.all([
    prisma.customer.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.orderAction.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
  ]);
  return <PoWizard
    enabled={ctx.permissions.has(PERMISSIONS.CREATE_PO)}
    customers={customers.map((c) => ({
      value: c.id, label: c.name, sublabel: [c.gstin, c.stateCode ? `State ${c.stateCode}` : null].filter(Boolean).join(" · "),
      gstin: c.gstin, stateCode: c.stateCode, tenantAccountId: c.tenantAccountId, domain: c.domain,
    }))}
    vendors={vendors.map((v) => ({
      value: v.id, label: v.name, sublabel: [v.gstin, v.stateCode ? `State ${v.stateCode}` : null].filter(Boolean).join(" · "),
      gstin: v.gstin, stateCode: v.stateCode,
    }))}
    products={products.map((p) => ({
      value: p.sku, label: p.name, sublabel: `${p.sku} · ${p.defaultPurchaseRate.toString()} · ${p.defaultGstRate.toString()}%`,
      sku: p.sku, unit: p.defaultUnit, rate: p.defaultPurchaseRate.toString(), taxRate: p.defaultGstRate.toString(), platform: p.servicePlatform,
    }))}
    orderActions={orderActions.map((a) => ({ value: a.code, label: a.label }))}
  />;
}
