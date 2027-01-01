import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { Alert, PageHeader } from "@/components/ui/primitives";
import { Info } from "lucide-react";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function InternalPoPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, poType: "INTERNAL_PLACEHOLDER" });
  return (
    <div className="space-y-5">
      <PageHeader title="Internal Customer PO References" description="Internal reference documents. PO number is generated automatically upon approval." />
      <Alert tone="amber"><Info className="h-4 w-4 shrink-0" />These are internal placeholder references — NOT customer-issued purchase orders.</Alert>
      <PoTable rows={rows} title="Internal Customer POs" />
    </div>
  );
}
