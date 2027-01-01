import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { Alert, PageHeader } from "@/components/ui/primitives";
import { ShieldCheck } from "lucide-react";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function CancelledPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, status: "CANCELLED" });
  return (
    <div className="space-y-5">
      <PageHeader title="Cancelled Purchase Orders" description="Status-based cancellations with full record retention." />
      <Alert tone="blue"><ShieldCheck className="h-4 w-4 shrink-0" />Original numbers, snapshots, revisions, PDFs and audit history remain permanently retained.</Alert>
      <PoTable rows={rows} title="Cancelled POs" />
    </div>
  );
}
