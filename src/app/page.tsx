import Link from "next/link";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { formatINR } from "@/lib/finance";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { kolkataYear } from "@/lib/utils";

export const dynamic = "force-dynamic";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card><CardContent className="p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-slate-400">{sub}</p>}
    </CardContent></Card>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission(PERMISSIONS.VIEW);
  const sp = await searchParams;
  const where: Prisma.PurchaseOrderWhereInput = { softDeletedAt: null };
  if (sp.status) where.status = sp.status as never;
  if (sp.poType) where.poType = sp.poType as never;
  if (sp.customerId) where.customerId = sp.customerId;
  if (sp.vendorId) where.vendorId = sp.vendorId;
  if (sp.q) where.basePoNumber = { contains: sp.q };
  const [all, customers, vendors, backup, failedDocs, company] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where, orderBy: { createdAt: "desc" }, take: 500,
      include: { customer: { select: { name: true } }, vendor: { select: { name: true } } },
    }),
    prisma.customer.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.documentGenerationJob.findMany({ where: { status: "FAILED" }, take: 10 }),
    prisma.company.findFirst(),
  ]);

  const year = kolkataYear();
  const monthPrefix = `${new Date().toISOString().slice(0, 7)}-`;
  const vendorPos = all.filter((p) => p.poType === "VENDOR" && p.status === "APPROVED");
  const internalPos = all.filter((p) => p.poType === "INTERNAL_PLACEHOLDER" && p.status === "APPROVED");
  const monthValue = vendorPos.filter((p) => p.poDate?.toISOString().startsWith(monthPrefix))
    .reduce((sum, p) => sum.plus(p.grandTotal), new (await import("decimal.js")).default("0"));
  const yearValue = vendorPos.filter((p) => p.poDate?.toISOString().startsWith(`${year}-`))
    .reduce((sum, p) => sum.plus(p.grandTotal), new (await import("decimal.js")).default("0"));
  const vendorSummary = Object.entries(vendorPos.reduce<Record<string, number>>((acc, p) => {
    const name = p.vendor?.name ?? "—";
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const customerSummary = Object.entries(vendorPos.reduce<Record<string, number>>((acc, p) => {
    const name = p.customer.name;
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">{company?.name ?? "Nexelt Digital Private Limited"} · Vendor PO values and internal placeholder values are reported separately.</p>
        </div>
        <Button asChild><Link href="/purchase-orders/new">Create Purchase Order</Link></Button>
      </div>

      <form className="flex flex-wrap gap-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
        <input name="q" defaultValue={sp.q} placeholder="PO number" className="h-8 rounded border border-slate-300 px-2" />
        <select name="poType" defaultValue={sp.poType ?? ""} className="h-8 rounded border border-slate-300 px-2">
          <option value="">All PO types</option><option value="VENDOR">Vendor PO</option><option value="INTERNAL_PLACEHOLDER">Internal Placeholder</option>
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className="h-8 rounded border border-slate-300 px-2">
          <option value="">All statuses</option><option value="DRAFT">Draft</option><option value="PENDING_APPROVAL">Pending Approval</option><option value="APPROVED">Approved</option><option value="CANCELLED">Cancelled</option>
        </select>
        <select name="customerId" defaultValue={sp.customerId ?? ""} className="h-8 rounded border border-slate-300 px-2">
          <option value="">All customers</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="vendorId" defaultValue={sp.vendorId ?? ""} className="h-8 rounded border border-slate-300 px-2">
          <option value="">All vendors</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        <Button size="sm" type="submit" variant="secondary">Filter</Button>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total Vendor POs" value={String(all.filter((p) => p.poType === "VENDOR").length)} sub="PO-[VND]-[YY]-[NNNNN]" />
        <Stat label="Total Internal POs" value={String(all.filter((p) => p.poType === "INTERNAL_PLACEHOLDER").length)} sub="INT-[SRC]-[YY]-[NNNNN]" />
        <Stat label="Draft POs" value={String(all.filter((p) => p.status === "DRAFT").length)} />
        <Stat label="Pending Approvals" value={String(all.filter((p) => p.status === "PENDING_APPROVAL").length)} />
        <Stat label="Approved POs" value={String(all.filter((p) => p.status === "APPROVED").length)} />
        <Stat label="Cancelled POs" value={String(all.filter((p) => p.status === "CANCELLED").length)} />
        <Stat label="Current Month PO Value" value={formatINR(monthValue)} sub="Approved vendor POs only" />
        <Stat label="Current Year PO Value" value={formatINR(yearValue)} sub={`${year} approved vendor POs`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Recent Purchase Orders</CardTitle><Link href="/purchase-orders" className="text-xs font-medium text-blue-700">View all</Link></CardHeader>
          <CardContent className="p-0">
            <DataTable headers={["PO Number", "Date", "Customer", "Vendor", "Total", "Status"]}>
              {all.slice(0, 10).map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-blue-700"><Link href={`/purchase-orders/${p.id}`}>{p.basePoNumber ?? "DRAFT"}</Link></td>
                  <td className="px-4 py-2.5 text-slate-600">{p.poDate?.toISOString().slice(0, 10) ?? "—"}</td>
                  <td className="px-4 py-2.5">{p.customer.name}</td>
                  <td className="px-4 py-2.5 text-slate-600">{p.vendor?.name ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(p.grandTotal)}</td>
                  <td className="px-4 py-2.5"><Badge tone={p.status === "APPROVED" ? "green" : p.status === "CANCELLED" ? "red" : p.status === "PENDING_APPROVAL" ? "amber" : "slate"}>{p.status.replace("_", " ")}</Badge></td>
                </tr>
              ))}
            </DataTable>
          </CardContent>
        </Card>
        <div className="space-y-5">
          <Card><CardHeader><CardTitle>System Status</CardTitle></CardHeader><CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between"><span className="text-slate-500">Latest backup</span><Badge tone={backup?.status === "SUCCESS" ? "green" : backup ? "red" : "amber"}>{backup ? `${backup.status} · ${backup.startedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : "Not yet run"}</Badge></div>
            <div className="flex items-center justify-between"><span className="text-slate-500">Pending PDF failures</span><Badge tone={failedDocs.length ? "red" : "green"}>{failedDocs.length}</Badge></div>
            <Link href="/admin/backup" className="inline-block font-medium text-blue-700">Backup & Recovery →</Link>
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Vendor-wise PO Summary</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">
            {vendorSummary.length === 0 ? <p className="text-slate-500">No approved vendor POs yet.</p> : vendorSummary.map(([name, count]) => (
              <div key={name} className="flex justify-between"><span className="truncate text-slate-700">{name}</span><span className="font-medium">{count}</span></div>
            ))}
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Customer-wise PO Summary</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">
            {customerSummary.length === 0 ? <p className="text-slate-500">No approved vendor POs yet.</p> : customerSummary.map(([name, count]) => (
              <div key={name} className="flex justify-between"><span className="truncate text-slate-700">{name}</span><span className="font-medium">{count}</span></div>
            ))}
          </CardContent></Card>
        </div>
      </div>
    </div>
  );
}
