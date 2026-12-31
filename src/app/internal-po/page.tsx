import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { loadPoRows } from "@/lib/page-data";
import { PoTable } from "@/components/po-table";

export const dynamic = "force-dynamic";

export default async function InternalPoPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const rows = await loadPoRows({ softDeletedAt: null, poType: "INTERNAL_PLACEHOLDER" });
  return <div className="space-y-3"><div><h1 className="text-2xl font-semibold">Internal Customer PO References</h1>
    <p className="text-sm text-slate-500">INT-[SRC]-[YY]-[NNNNN] · Internal placeholder reference documents — NOT customer-issued purchase orders.</p></div>
    <PoTable rows={rows} title="Internal Placeholder POs" /></div>;
}
