import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Alert, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/primitives";

const REPORTS = [
  { type: "vendor", title: "Vendor-wise PO Register", desc: "All vendor purchase orders with totals and references" },
  { type: "customer", title: "Customer-wise PO Register", desc: "POs grouped by end customer" },
  { type: "monthly", title: "Monthly PO Register", desc: "Date-filtered monthly ordering activity" },
  { type: "yearly", title: "Yearly PO Register", desc: "Calendar-year ordering activity" },
  { type: "gst", title: "GST Summary", desc: "Taxable value and GST amount breakdown" },
  { type: "internal", title: "Internal Placeholder POs", desc: "INT-[SRC]-[YY]-[NNNNN] reference documents" },
  { type: "cancelled", title: "Cancelled POs", desc: "Status-based cancellations with preserved numbers" },
  { type: "revisions", title: "Revision Register", desc: "All POs with revisions beyond Rev 01" },
];

export default async function ReportsPage() {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const canExport = ctx.permissions.has(PERMISSIONS.EXPORT_REPORTS);
  return (
    <div className="space-y-5">
      <PageHeader title="Reports & Exports" description="CSV / XLSX exports for all registered purchase order activity." />
      <Alert tone="blue"><ShieldCheck className="h-4 w-4 shrink-0" />Spreadsheet formula injection protection is applied to every exported text cell.</Alert>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <Card key={r.type} className="flex flex-col">
            <CardHeader><CardTitle>{r.title}</CardTitle></CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              <p className="text-xs leading-5 text-muted">{r.desc}</p>
              <div className="flex flex-wrap gap-2">
                <a href={`/api/reports?type=${r.type}&format=csv`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover">
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
                {canExport && (
                  <a href={`/api/reports?type=${r.type}&format=xlsx`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary hover:bg-surface-subtle">
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                  </a>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
