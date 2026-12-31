import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function CancelledPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, status: "CANCELLED" });
  return <div className="space-y-3"><div><h1 className="text-2xl font-semibold">Cancelled Purchase Orders</h1>
    <p className="text-sm text-slate-500">Cancellation is status-based only; original numbers, snapshots, revisions, PDFs and audit history remain permanently retained.</p></div>
    <PoTable rows={rows} title="Cancelled POs" /></div>;
}
