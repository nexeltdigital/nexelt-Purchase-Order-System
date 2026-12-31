import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function ProductsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const rows = await prisma.product.findMany({ orderBy: { name: "asc" }, take: 500 });
  return <MastersManager entity="products" title="Products / SKUs" rows={rows as unknown as Array<Record<string, unknown>>} canManage={ctx.permissions.has(PERMISSIONS.MANAGE_PRODUCTS)} />;
}
