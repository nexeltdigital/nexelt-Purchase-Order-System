import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function VendorsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  return <MastersManager entity="vendors" title="Vendors / Distributors" canManage={ctx.permissions.has(PERMISSIONS.MANAGE_VENDORS)} />;
}
