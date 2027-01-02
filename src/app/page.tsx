import Link from "next/link";
import Decimal from "decimal.js";
import { Prisma } from "@/generated/prisma/client";
import {
  FileText, Clock3, CheckCircle2, IndianRupee, PlusCircle, ClipboardCheck,
  BarChart3, ShieldCheck, DatabaseBackup, ArrowUpRight, Building2, Truck, MessageSquareWarning,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { formatINR } from "@/lib/finance";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable, PageHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatPoDate, kolkataYear } from "@/lib/utils";

export const dynamic = "force-dynamic";

const ZERO = new Decimal("0");
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUS_TONE = {
  DRAFT: "slate",
  PENDING_APPROVAL: "amber",
  CHANGES_REQUESTED: "amber",
  REJECTED: "red",
  APPROVED: "green",
  CANCELLED: "red",
} as const;

function Metric({ label, value, sub, icon: Icon, accent = "brand" }: {
  label: string; value: string; sub?: string; icon: React.ComponentType<{ className?: string }>;
  accent?: "brand" | "success" | "warning" | "danger";
}) {
  const accents = {
    brand: "bg-brand-soft text-brand-ink",
    success: "bg-success-soft text-success-ink",
    warning: "bg-warning-soft text-warning-ink",
    danger: "bg-danger-soft text-danger-ink",
  };
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-1.5 truncate text-2xl font-semibold tracking-tight tabular-nums text-ink">{value}</p>
          {sub && <p className="mt-1 truncate text-[11px] text-muted-light">{sub}</p>}
        </div>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accents[accent]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </CardContent>
    </Card>
  );
}

function DistributionBar({ label, value, total, suffix }: { label: string; value: number | Decimal; total: number | Decimal; suffix?: string }) {
  const pct = new Decimal(total).isZero() ? 0 : new Decimal(value).div(total).mul(100).toNumber();
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-ink-secondary">{label}</span>
        <span className="shrink-0 font-medium tabular-nums text-ink">{String(value)}{suffix ?? ""} <span className="text-muted-light">({Math.round(pct)}%)</span></span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
        <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
      </div>
    </div>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requirePermission(PERMISSIONS.VIEW);
  const canCreate = ctx.permissions.has(PERMISSIONS.CREATE_PO);
  const sp = await searchParams;
  const where: Prisma.PurchaseOrderWhereInput = { softDeletedAt: null };
  if (sp.status) where.status = sp.status as never;
  if (sp.poType) where.poType = sp.poType as never;
  if (sp.customerId) where.customerId = sp.customerId;
  if (sp.vendorId) where.vendorId = sp.vendorId;
  if (sp.q) where.basePoNumber = { contains: sp.q };

  const [all, customers, vendors, backup, failedDocs, company, pendingCorrections] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where, orderBy: { createdAt: "desc" }, take: 500,
      include: { customer: { select: { name: true } }, vendor: { select: { name: true } }, customerPoRef: { select: { placeholderPoNumber: true } } },
    }),
    prisma.customer.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.vendor.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.documentGenerationJob.findMany({ where: { status: "FAILED" }, take: 10 }),
    prisma.company.findFirst(),
    prisma.purchaseOrder.findMany({
      where: { softDeletedAt: null, status: "CHANGES_REQUESTED", createdById: ctx.id },
      orderBy: { updatedAt: "desc" },
      take: 20,
      include: {
        customer: { select: { name: true } },
        approvals: {
          where: { action: "REQUEST_CHANGES" },
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { actor: { select: { name: true } } },
        },
      },
    }),
  ]);

  const year = kolkataYear();
  const vendorPos = all.filter((p) => p.poType === "VENDOR" && p.status === "APPROVED");
  const internalPos = all.filter((p) => p.poType === "INTERNAL_PLACEHOLDER" && p.status === "APPROVED");
  const monthKey = (d: Date | null) => d ? d.toISOString().slice(0, 7) : "";
  const now = new Date();
  const monthPrefix = now.toISOString().slice(0, 7);
  const monthValue = vendorPos.filter((p) => monthKey(p.poDate) === monthPrefix)
    .reduce((sum, p) => sum.plus(p.grandTotal), ZERO);
  const yearValue = vendorPos.filter((p) => p.poDate?.getUTCFullYear() === year)
    .reduce((sum, p) => sum.plus(p.grandTotal), ZERO);
  const internalValue = internalPos.reduce((sum, p) => sum.plus(p.grandTotal), ZERO);

  const statusCounts = {
    DRAFT: all.filter((p) => p.status === "DRAFT").length,
    PENDING_APPROVAL: all.filter((p) => p.status === "PENDING_APPROVAL").length,
    CHANGES_REQUESTED: all.filter((p) => p.status === "CHANGES_REQUESTED").length,
    REJECTED: all.filter((p) => p.status === "REJECTED").length,
    APPROVED: all.filter((p) => p.status === "APPROVED").length,
    CANCELLED: all.filter((p) => p.status === "CANCELLED").length,
  };

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1));
    const key = d.toISOString().slice(0, 7);
    const orders = vendorPos.filter((p) => monthKey(p.poDate) === key);
    return {
      key,
      label: `${MONTH_LABELS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`,
      count: orders.length,
      value: orders.reduce((s, p) => s.plus(p.grandTotal), ZERO),
    };
  });
  const maxMonth = months.reduce((m, x) => x.value.gt(m) ? x.value : m, ZERO);

  const byVendor = Object.entries(vendorPos.reduce<Record<string, { count: number; value: Decimal }>>((acc, p) => {
    const name = p.vendor?.name ?? "Unassigned";
    if (!acc[name]) acc[name] = { count: 0, value: ZERO };
    acc[name].count += 1;
    acc[name].value = acc[name].value.plus(p.grandTotal);
    return acc;
  }, {})).sort((a, b) => b[1].value.comparedTo(a[1].value)).slice(0, 5);

  const byCustomer = Object.entries(vendorPos.reduce<Record<string, number>>((acc, p) => {
    acc[p.customer.name] = (acc[p.customer.name] ?? 0) + 1;
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`${company?.name ?? "Nexelt Digital Private Limited"} · Vendor Purchase Order values and Internal Customer PO values are reported separately.`}
        badge={<Badge tone="blue">{year} · Asia/Kolkata</Badge>}
        actions={canCreate ? (
          <>
            <Button asChild><Link href="/purchase-orders/new"><PlusCircle className="h-4 w-4" /> Create Purchase Order</Link></Button>
            <Button asChild variant="outline"><Link href="/pending-approvals"><ClipboardCheck className="h-4 w-4" /> Pending Approvals</Link></Button>
          </>
        ) : <Button asChild variant="outline"><Link href="/purchase-orders"><FileText className="h-4 w-4" /> View Purchase Orders</Link></Button>}
      />

      <Card>
        <form className="flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-[160px] flex-1 sm:max-w-xs">
            <label htmlFor="dash-q" className="mb-1 block text-[11px] font-medium text-muted">PO number</label>
            <input id="dash-q" name="q" defaultValue={sp.q} placeholder="Search PO number" className="h-9 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-muted-light focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
          </div>
          <div className="w-40">
            <label htmlFor="dash-type" className="mb-1 block text-[11px] font-medium text-muted">PO type</label>
            <select id="dash-type" name="poType" defaultValue={sp.poType ?? ""} className="h-9 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink focus:border-brand focus:outline-none">
              <option value="">All types</option><option value="VENDOR">Vendor Purchase Order</option><option value="INTERNAL_PLACEHOLDER">Internal Customer PO</option>
            </select>
          </div>
          <div className="w-40">
            <label htmlFor="dash-status" className="mb-1 block text-[11px] font-medium text-muted">Status</label>
            <select id="dash-status" name="status" defaultValue={sp.status ?? ""} className="h-9 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink focus:border-brand focus:outline-none">
              <option value="">All statuses</option><option value="DRAFT">Draft</option><option value="PENDING_APPROVAL">Pending Approval</option><option value="CHANGES_REQUESTED">Changes Requested</option><option value="REJECTED">Rejected</option><option value="APPROVED">Approved</option><option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div className="w-44">
            <label htmlFor="dash-customer" className="mb-1 block text-[11px] font-medium text-muted">Customer</label>
            <select id="dash-customer" name="customerId" defaultValue={sp.customerId ?? ""} className="h-9 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink focus:border-brand focus:outline-none">
              <option value="">All customers</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="w-44">
            <label htmlFor="dash-vendor" className="mb-1 block text-[11px] font-medium text-muted">Vendor</label>
            <select id="dash-vendor" name="vendorId" defaultValue={sp.vendorId ?? ""} className="h-9 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-sm text-ink focus:border-brand focus:outline-none">
              <option value="">All vendors</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
          <Button size="sm" type="submit" variant="secondary">Apply filters</Button>
        </form>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Approved Vendor Value" value={formatINR(yearValue)} sub={`${year} calendar year · ${vendorPos.length} POs`} icon={IndianRupee} accent="brand" />
        <Metric label="Current Month Value" value={formatINR(monthValue)} sub="Approved vendor POs" icon={BarChart3} accent="success" />
        <Metric label="Pending Approvals" value={String(statusCounts.PENDING_APPROVAL)} sub="Awaiting Master Admin issue" icon={Clock3} accent="warning" />
        <Metric label="Total PO Records" value={String(all.length)} sub={`${all.filter((p) => p.poType === "VENDOR").length} vendor · ${all.filter((p) => p.poType === "INTERNAL_PLACEHOLDER").length} internal customer PO`} icon={FileText} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="min-w-0 space-y-5 xl:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Monthly Vendor Purchase Order Value</CardTitle>
                <p className="mt-0.5 text-[11px] text-muted">Approved vendor POs by PO date · last 6 months</p>
              </div>
              <Badge tone="blue">INR</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid h-44 grid-cols-6 items-end gap-3 sm:gap-5">
                {months.map((m) => {
                  const height = maxMonth.isZero() ? 4 : Math.max(4, m.value.div(maxMonth).mul(100).toNumber());
                  return (
                    <div key={m.key} className="flex h-full min-w-0 flex-col items-center justify-end gap-2">
                      <span className="truncate text-[10px] font-medium tabular-nums text-muted" title={formatINR(m.value)}>
                        {m.value.isZero() ? "—" : formatINR(m.value)}
                      </span>
                      <div className="flex w-full max-w-[64px] flex-1 items-end">
                        <div className="w-full rounded-t-md bg-brand/85 transition-all" style={{ height: `${height}%` }} title={`${m.label}: ${formatINR(m.value)} (${m.count} POs)`} />
                      </div>
                      <span className="truncate text-[11px] font-medium text-ink-secondary">{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Purchase Orders</CardTitle>
              <Link href="/purchase-orders" className="inline-flex items-center gap-1 text-xs font-medium text-brand-ink hover:underline">View all <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable headers={["PO Number", "Date", "Customer", "Vendor", "Total", "Status"]}>
                {all.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted">No purchase orders match the current filters.</td></tr>
                ) : all.slice(0, 10).map((p) => (
                  <tr key={p.id} className="hover:bg-surface-hover">
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      <Link href={`/purchase-orders/${p.id}`} className="text-brand-ink hover:underline">{p.basePoNumber ?? "DRAFT"}</Link>
                      {p.currentRevisionNo > 1 && <span className="ml-1.5 text-[11px] text-muted">Rev {String(p.currentRevisionNo).padStart(2, "0")}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">{p.poDate ? formatPoDate(p.poDate) : "—"}</td>
                    <td className="px-4 py-3 text-ink-secondary">{p.customer.name}</td>
                    <td className="px-4 py-3 text-muted">{p.vendor?.name ?? p.customerPoRef?.placeholderPoNumber ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-ink">{formatINR(p.grandTotal)}</td>
                    <td className="whitespace-nowrap px-4 py-3"><Badge tone={STATUS_TONE[p.status as keyof typeof STATUS_TONE] ?? "slate"}>{p.status.replace(/_/g, " ")}</Badge></td>
                  </tr>
                ))}
              </DataTable>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          {pendingCorrections.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Pending Corrections</CardTitle><Badge tone="amber">{pendingCorrections.length} awaiting your action</Badge></CardHeader>
              <CardContent className="space-y-3">
                {pendingCorrections.map((p) => {
                  const remark = p.approvals[0];
                  return (
                    <div key={p.id} className="rounded-lg border border-warning-border bg-warning-soft/40 p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/purchase-orders/${p.id}`} className="font-semibold text-brand-ink hover:underline">{p.basePoNumber ?? "DRAFT (unassigned)"}</Link>
                        <span className="text-muted">{p.customer.name}</span>
                      </div>
                      {remark?.comment && <p className="mt-1.5 text-ink-secondary"><strong>{remark.actor?.name ?? "Master Admin"}:</strong> {remark.comment}</p>}
                      <Link href={`/purchase-orders/new?edit=${p.id}`} className="mt-2 inline-flex items-center gap-1 font-medium text-brand-ink hover:underline">
                        <MessageSquareWarning className="h-3.5 w-3.5" /> Correct & Resubmit <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader><CardTitle>Quick Actions</CardTitle></CardHeader>
            <CardContent className="grid gap-2">
              {canCreate && <Link href="/purchase-orders/new" className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:bg-surface-hover">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand-ink"><PlusCircle className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-ink">Create Purchase Order</span><span className="block text-[11px] text-muted">Vendor Purchase Order or Internal Customer PO</span></span>
                <ArrowUpRight className="h-4 w-4 text-muted-light" />
              </Link>}
              <Link href="/purchase-orders" className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:bg-surface-hover">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-subtle text-ink-secondary"><FileText className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-ink">All Purchase Orders</span><span className="block text-[11px] text-muted">Search, filter and inspect records</span></span>
                <ArrowUpRight className="h-4 w-4 text-muted-light" />
              </Link>
              <Link href="/reports" className="flex items-center gap-3 rounded-lg border border-line p-3 transition-colors hover:bg-surface-hover">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-subtle text-ink-secondary"><BarChart3 className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-ink">Reports & Exports</span><span className="block text-[11px] text-muted">Registers and GST summaries</span></span>
                <ArrowUpRight className="h-4 w-4 text-muted-light" />
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Status Breakdown</CardTitle><span className="text-[11px] text-muted">{all.length} total</span></CardHeader>
            <CardContent className="space-y-3">
              {(Object.entries(statusCounts) as Array<[keyof typeof STATUS_TONE, number]>).map(([status, count]) => (
                <DistributionBar key={status} label={status.replace(/_/g, " ")} value={count} total={all.length} />
              ))}
              <div className="border-t border-line pt-3 text-xs text-muted">
                <div className="flex justify-between"><span>Internal placeholder value</span><span className="font-medium tabular-nums text-ink">{formatINR(internalValue)}</span></div>
                <p className="mt-1 text-[11px] text-muted-light">Reported separately from vendor POs</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Top Vendors <Truck className="h-3.5 w-3.5 text-muted-light" /></CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {byVendor.length === 0 ? <p className="text-xs text-muted">No approved vendor POs yet.</p> :
                byVendor.map(([name, v]) => <DistributionBar key={name} label={name} value={v.value} total={yearValue} />)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Top Customers <Building2 className="h-3.5 w-3.5 text-muted-light" /></CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {byCustomer.length === 0 ? <p className="text-xs text-muted">No approved vendor POs yet.</p> :
                byCustomer.map(([name, count]) => <DistributionBar key={name} label={name} value={count} total={vendorPos.length} />)}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>System Status</CardTitle><ShieldCheck className="h-4 w-4 text-success" /></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Latest backup</span>
                <Badge tone={backup?.status === "SUCCESS" ? "green" : backup ? "red" : "amber"}>
                  {backup ? `${backup.status} · ${backup.startedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : "Not yet run"}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted">Pending PDF failures</span>
                <Badge tone={failedDocs.length ? "red" : "green"}>{failedDocs.length}</Badge>
              </div>
              <Link href="/admin/backup" className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline">
                <DatabaseBackup className="h-3.5 w-3.5" /> Backup & Recovery <ArrowUpRight className="h-3 w-3" />
              </Link>
            </CardContent>
          </Card>

          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-4 text-xs text-muted card-shadow">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            <span>Issued PO numbers, snapshots and PDFs are immutable and permanently retained.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
