import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function PendingApprovalsPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, status: "PENDING_APPROVAL" });
  return <div className="space-y-3"><div><h1 className="text-2xl font-semibold">Pending Approvals</h1>
    <p className="text-sm text-slate-500">Master Admin approval allocates official PO numbers and persists immutable snapshots.</p></div>
    <PoTable rows={rows} title="Awaiting Approval" /></div>;
}
