import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function PurchaseOrdersPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null });
  return <PoTable rows={rows} title="All Purchase Orders" />;
}
