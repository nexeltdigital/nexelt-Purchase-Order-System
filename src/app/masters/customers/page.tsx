import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { MastersManager } from "@/components/masters-manager";
export const dynamic = "force-dynamic";
export default async function CustomersPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const rows = await prisma.customer.findMany({ orderBy: { name: "asc" }, take: 500 });
  return <MastersManager entity="customers" title="Customers" rows={rows as unknown as Array<Record<string, unknown>>} canManage={ctx.permissions.has(PERMISSIONS.MANAGE_CUSTOMERS)} />;
}
