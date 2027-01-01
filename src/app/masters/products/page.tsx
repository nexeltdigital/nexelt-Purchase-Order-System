import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function ProductsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  return <MastersManager entity="products" title="Products / SKUs" canManage={ctx.permissions.has(PERMISSIONS.MANAGE_PRODUCTS)} />;
}
