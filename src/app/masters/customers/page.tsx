import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function CustomersPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  return <MastersManager entity="customers" title="Customers" canManage={ctx.permissions.has(PERMISSIONS.MANAGE_CUSTOMERS)} />;
}
