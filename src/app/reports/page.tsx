import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";

const REPORTS = [
  ["vendor", "Vendor-wise PO Register", "All vendor purchase orders with totals and references"],
  ["customer", "Customer-wise PO Register", "POs grouped by end customer"],
  ["monthly", "Monthly PO Register", "Date-filtered monthly ordering activity"],
  ["yearly", "Yearly PO Register", "Calendar-year ordering activity"],
  ["gst", "GST Summary", "Taxable value and GST amount breakdown"],
  ["internal", "Internal Placeholder POs", "INT-[SRC]-[YY]-[NNNNN] reference documents"],
  ["cancelled", "Cancelled POs", "Status-based cancellations with preserved numbers"],
  ["revisions", "Revision Register", "All POs with revisions beyond Rev 01"],
];

export default async function ReportsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const canExport = ctx.permissions.has(PERMISSIONS.EXPORT_REPORTS);
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-semibold">Reports & Exports</h1>
      <p className="text-sm text-slate-500">CSV / XLSX exports · Spreadsheet formula injection protection applied to every text cell.</p></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {REPORTS.map(([type, title, desc]) => <Card key={type}><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="space-y-3">
        <p className="text-xs text-slate-500">{desc}</p>
        <div className="flex gap-2">
          <a href={`/api/reports?type=${type}&format=csv`} className="rounded bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800">CSV</a>
          {canExport && <a href={`/api/reports?type=${type}&format=xlsx`} className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">Excel</a>}
        </div>
      </CardContent></Card>)}
    </div>
  </div>;
}
