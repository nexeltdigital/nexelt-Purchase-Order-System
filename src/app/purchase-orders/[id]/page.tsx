import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission, permissionsForRoles } from "@/lib/rbac";
import { formatINR } from "@/lib/finance";
import { formatPoDate } from "@/lib/utils";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";
import { PoActions } from "@/components/po-actions";

export const dynamic = "force-dynamic";

export default async function PoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePermission("po.view");
  const { id } = await params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      customer: true, vendor: true, customerPoRef: { include: { attachments: true } },
      draftItems: { orderBy: { lineNo: "asc" } },
      revisions: { orderBy: { revisionNo: "desc" }, include: { items: { orderBy: { lineNo: "asc" } }, document: true } },
      approvals: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true, email: true } } } },
      attachments: true,
    },
  });
  if (!po) notFound();
  const perms = [...permissionsForRoles(ctx.roles)];
  const latest = po.revisions[0] ?? null;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <Link href="/purchase-orders" className="text-xs text-blue-700">← All Purchase Orders</Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{po.basePoNumber ?? "DRAFT (official number unassigned)"}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {po.poType === "VENDOR" ? "Vendor Purchase Order" : "Internal Placeholder Reference — NOT a customer-issued PO"}
          {" · "}PO Date: {po.poDate ? formatPoDate(po.poDate) : "—"}
          {" · "}Delivery Due: {po.deliveryDue ? formatPoDate(po.deliveryDue) : "—"}
        </p>
      </div>
      <Badge tone={po.status === "APPROVED" ? "green" : po.status === "CANCELLED" ? "red" : po.status === "PENDING_APPROVAL" ? "amber" : "slate"}>{po.status.replace("_", " ")}</Badge>
    </div>

    <PoActions poId={po.id} status={po.status} permissions={perms} />

    {po.status === "CANCELLED" && <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><strong>Cancelled:</strong> {po.cancelReason} · {po.cancelledAt?.toISOString().slice(0, 16).replace("T", " ")} UTC. Number, revisions, PDFs and audit records remain permanently retained.</div>}

    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Parties & Order Reference</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
        <p><span className="text-slate-500">End Customer:</span> <strong>{po.customer.name}</strong> {po.customer.gstin && <span className="text-xs text-slate-500">({po.customer.gstin})</span>}</p>
        <p><span className="text-slate-500">Vendor / Distributor:</span> <strong>{po.vendor?.name ?? "N/A"}</strong></p>
        <p><span className="text-slate-500">Customer PO Ref:</span> {po.customerPoRef?.placeholderPoNumber ?? po.customerPoRef?.originalPoNumber ?? "—"} <Badge tone={po.customerPoRef?.kind === "ORIGINAL" ? "green" : "amber"}>{po.customerPoRef?.kind ?? "N/A"}</Badge></p>
        <p><span className="text-slate-500">Service / Platform:</span> {po.servicePlatform ?? "—"}</p>
        <p><span className="text-slate-500">Tenant / Account ID:</span> {po.tenantAccountId ?? "—"}</p>
        <p><span className="text-slate-500">Order Action:</span> {po.orderAction ?? "—"}</p>
        <p><span className="text-slate-500">Domain:</span> {po.domain ?? "—"}</p>
        <p><span className="text-slate-500">Payment Terms:</span> {po.paymentTerms} · <span className="text-slate-500">Currency:</span> {po.currency}</p>
        {po.notes && <p className="rounded bg-slate-50 p-2 text-xs text-slate-600">{po.notes}</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Financial Summary</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{formatINR(po.subtotal)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">GST</span><span className="tabular-nums">{formatINR(po.gstAmount)}</span></div>
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold"><span>Grand Total</span><span className="tabular-nums text-blue-700">{formatINR(po.grandTotal)}</span></div>
        <p className="pt-1 text-xs text-slate-500">{po.amountInWords}</p>
        <p className="pt-2 text-xs text-slate-400">Tax treatment: {po.taxTreatment ?? "auto"} · Place of supply: {po.placeOfSupplyStateCode ?? "—"}</p>
      </CardContent></Card>
    </div>

    <Card><CardHeader><CardTitle>Line Items</CardTitle></CardHeader><CardContent className="p-0">
      <DataTable headers={["#", "Item / Description", "SKU", "Qty", "Unit", "Rate", "Tax%", "Amount", "Term"]}>
        {(latest?.items.length ? latest.items : po.draftItems).map((i, idx) => (
          <tr key={idx}>
            <td className="px-4 py-3">{i.lineNo}</td>
            <td className="px-4 py-3">{i.description}</td>
            <td className="px-4 py-3 text-xs text-slate-600">{i.sku ?? "—"}</td>
            <td className="px-4 py-3 text-right tabular-nums">{i.quantity.toString()}</td>
            <td className="px-4 py-3">{i.unit}</td>
            <td className="px-4 py-3 text-right tabular-nums">{formatINR(i.unitRate)}</td>
            <td className="px-4 py-3 text-right">{i.taxRate.toString()}%</td>
            <td className="px-4 py-3 text-right font-medium tabular-nums">{formatINR(i.amount)}</td>
            <td className="px-4 py-3 text-xs text-slate-500">{[i.subscriptionStartDate ? formatPoDate(i.subscriptionStartDate) : null, i.subscriptionEndDate ? formatPoDate(i.subscriptionEndDate) : null].filter(Boolean).join(" to ") || i.subscriptionTerm || "—"} | Auto-renew: {i.autoRenew ? "On" : "Off"}</td>
          </tr>
        ))}
      </DataTable>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>Immutable Revisions & Archived PDFs</CardTitle></CardHeader><CardContent className="p-0">
      <DataTable headers={["Revision", "PO Number", "Reason", "Template", "PDF", "SHA-256"]}>
        {po.revisions.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No issued revisions yet. Approve this PO to allocate its official number.</td></tr>
          : po.revisions.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-3 font-medium">{r.revisionLabel}</td>
              <td className="px-4 py-3 font-mono text-xs">{r.poNumber}</td>
              <td className="px-4 py-3 text-xs text-slate-600">{r.revisionReason ?? "Initial issue"}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{r.templateVersion}</td>
              <td className="px-4 py-3 text-xs">{r.document?.status === "READY"
                ? <div className="flex gap-2"><a href={`/api/documents/${r.document.id}`} className="text-blue-700">Download</a><a href={`/api/documents/${r.document.id}?inline=true`} target="_blank" rel="noreferrer" className="text-blue-700">View</a></div>
                : <Badge tone="amber">{r.document?.status ?? "PENDING"}</Badge>}</td>
              <td className="px-4 py-3 font-mono text-[10px] text-slate-400">{r.document?.sha256.slice(0, 16) ?? "—"}…</td>
            </tr>
          ))}
      </DataTable>
    </CardContent></Card>

    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Attachments</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
        {[...po.attachments, ...(po.customerPoRef?.attachments ?? [])].length === 0 ? <p className="text-slate-500">No attachments.</p>
          : [...po.attachments, ...(po.customerPoRef?.attachments ?? [])].map((a) => (
            <div key={a.id} className="flex justify-between"><a href={`/api/attachments/${a.id}`} className="text-blue-700">{a.originalFilename}</a><span className="text-xs text-slate-400">{a.mimeType} · {a.sha256.slice(0, 12)}…</span></div>
          ))}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Approval & Audit History</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">
        {po.approvals.map((a) => (
          <div key={a.id} className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0">
            <span><strong>{a.action}</strong> by {a.actor?.name ?? "system"}{a.comment ? ` — ${a.comment}` : ""}</span>
            <span className="text-slate-400">{a.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
          </div>
        ))}
      </CardContent></Card>
    </div>
  </div>;
}
