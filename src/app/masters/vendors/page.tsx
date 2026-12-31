import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function VendorsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const rows = await prisma.vendor.findMany({ orderBy: { name: "asc" }, take: 500 });
  return <MastersManager entity="vendors" title="Vendors / Distributors" rows={rows as unknown as Array<Record<string, unknown>>} canManage={ctx.permissions.has(PERMISSIONS.MANAGE_VENDORS)} />;
}
