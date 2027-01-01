import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { PageHeader } from "@/components/ui/primitives";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function PendingApprovalsPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, status: "PENDING_APPROVAL" });
  return (
    <div className="space-y-5">
      <PageHeader title="Pending Approvals" description="Master Admin approval allocates official PO numbers and persists immutable snapshots." />
      <PoTable rows={rows} title="Awaiting Approval" />
    </div>
  );
}
