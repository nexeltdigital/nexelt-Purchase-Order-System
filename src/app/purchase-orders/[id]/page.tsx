import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, FileText, AlertCircle, ShieldCheck, Paperclip, History } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, permissionsForRoles } from "@/lib/rbac";
import { formatINR } from "@/lib/finance";
import { formatPoDate } from "@/lib/utils";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";
import { PoActions } from "@/components/po-actions";

export const dynamic = "force-dynamic";

const STATUS_TONE = {
  DRAFT: "slate",
  PENDING_APPROVAL: "amber",
  CHANGES_REQUESTED: "amber",
  REJECTED: "red",
  APPROVED: "green",
  CANCELLED: "red",
} as const;

const statusLabel = (status: string) => status.replace(/_/g, " ");

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-line py-2.5 last:border-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-xs text-muted">{label}</dt>
      <dd className="min-w-0 text-sm font-medium text-ink sm:text-right">{value}</dd>
    </div>
  );
}

export default async function PoDetailPage({ params, searchParams }: { searchParams:Promise<{saved?:string}>; params: Promise<{ id: string }> }) {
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
  if (!po||po.softDeletedAt) notFound();
  const {saved}=await searchParams;
  const perms = [...permissionsForRoles(ctx.roles)];
  const latest = po.revisions[0] ?? null;
  const statusTone = STATUS_TONE[po.status as keyof typeof STATUS_TONE] ?? "slate";
  const attachments = [...new Map([...po.attachments, ...(po.customerPoRef?.attachments ?? [])].map(a=>[a.id,a])).values()];
  const isCreator = po.createdById === ctx.id;
  const lastReview = (action: "REQUEST_CHANGES" | "REJECT") =>
    [...po.approvals].reverse().find((a) => a.action === action) ?? null;
  const changesRequest = po.status === "CHANGES_REQUESTED" ? lastReview("REQUEST_CHANGES") : null;
  const rejection = po.status === "REJECTED" ? lastReview("REJECT") : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/purchase-orders" className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-ink hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> All Purchase Orders
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{po.basePoNumber ?? "DRAFT (official number unassigned)"}</h1>
            <Badge tone={statusTone}>{statusLabel(po.status)}</Badge>
            {po.currentRevisionNo > 1 && <Badge tone="blue">Rev {String(po.currentRevisionNo).padStart(2, "0")}</Badge>}
          </div>
          <p className="mt-1.5 text-sm text-muted">
            {po.poType === "VENDOR" ? "Vendor Purchase Order" : "Internal Customer PO — NOT a customer-issued PO"}
            {" · "}PO Date: {po.poDate ? formatPoDate(po.poDate) : "—"}
            {" · "}Delivery Due: {(latest?.deliveryDue??po.deliveryDue) ? formatPoDate((latest?.deliveryDue??po.deliveryDue)!) : "—"}
          </p>
        </div>
        {latest?.document?.status === "READY" && (
          <div className="flex flex-wrap gap-2">
            <a href={`/api/documents/${latest.document.id}?inline=true`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink-secondary hover:bg-surface-subtle">
              <ExternalLink className="h-4 w-4" /> View PDF / Print
            </a>
            <a href={`/api/documents/${latest.document.id}`} className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-hover">
              <Download className="h-4 w-4" /> Download PDF
            </a>
          </div>
        )}
      </div>

      {saved==="draft"&&po.status==="DRAFT"&&<Alert tone="green">Draft saved.</Alert>}
      {saved==="submitted"&&po.status==="PENDING_APPROVAL"&&<Alert tone="green">Submitted for approval.</Alert>}
      {saved==="edited"&&po.status==="PENDING_APPROVAL"&&<Alert tone="green">Changes saved. This PO remains in Pending Approval and requires explicit Master Admin approval to be issued.</Alert>}
      {saved==="corrected"&&po.status==="CHANGES_REQUESTED"&&<Alert tone="green">Corrections saved. Resubmit this PO when ready for approval.</Alert>}
      {saved==="resubmitted"&&po.status==="PENDING_APPROVAL"&&<Alert tone="green">Corrections resubmitted for approval.</Alert>}
      {latest&&latest.document?.status!=="READY"&&<Alert tone="amber">PO issued. PDF generation is pending. Check System Health before retrying.</Alert>}
      <PoActions poId={po.id} status={po.status} permissions={perms} isCreator={isCreator} />

      {changesRequest && (
        <Alert tone="amber"><AlertCircle className="h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p><strong>Correction requested by {changesRequest.actor?.name ?? "Master Admin"}{changesRequest.actor?.email ? ` (${changesRequest.actor.email})` : ""}:</strong> {changesRequest.comment}</p>
            <p className="text-xs text-muted">Requested {changesRequest.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · Returned to the original creator for correction. {isCreator ? "Edit the PO and resubmit when corrected." : ""}</p>
          </div>
        </Alert>
      )}

      {rejection && (
        <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p><strong>Rejected by {rejection.actor?.name ?? "Master Admin"}{rejection.actor?.email ? ` (${rejection.actor.email})` : ""} on {rejection.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC:</strong> {rejection.comment}</p>
            <p className="text-xs text-muted">This PO and all associated records are preserved. Rejected POs cannot be issued without an authorized reopening workflow.</p>
          </div>
        </Alert>
      )}

      {po.status === "CANCELLED" && (
        <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />
          <span><strong>Cancelled:</strong> {po.cancelReason} · {po.cancelledAt?.toISOString().slice(0, 16).replace("T", " ")} UTC. Number, revisions, PDFs and audit records remain permanently retained.</span>
        </Alert>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Parties & Order Reference</CardTitle></CardHeader>
          <CardContent>
            <dl>
              <Field label="End Customer" value={<>{po.customer.name} {po.customer.gstin && <span className="text-xs font-normal text-muted">({po.customer.gstin})</span>}</>} />
              <Field label="Vendor / Distributor" value={po.vendor?.name ?? "N/A"} />
              <Field label="Customer PO Ref" value={<span className="inline-flex flex-wrap items-center justify-end gap-2"><span className="font-mono text-xs">{po.customerPoRef?.placeholderPoNumber ?? po.customerPoRef?.originalPoNumber ?? "—"}</span><Badge tone={po.customerPoRef?.kind === "ORIGINAL" ? "green" : "amber"}>{po.customerPoRef?.kind ?? "N/A"}</Badge></span>} />
              <Field label="Service / Platform" value={po.servicePlatform ?? "—"} />
              <Field label="Tenant / Account ID" value={po.tenantAccountId ?? "—"} />
              <Field label="Order Action" value={po.orderAction ?? "—"} />
              <Field label="Domain" value={po.domain ?? "—"} />
              <Field label="Payment Terms" value={`${latest?.paymentTerms??po.paymentTerms} · ${po.currency}`} />
            </dl>
            {po.notes && <p className="mt-3 rounded-lg border border-line bg-surface-subtle/60 p-3 text-xs text-ink-secondary">{po.notes}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Financial Summary</CardTitle><Badge tone="blue">{po.currency}</Badge></CardHeader>
          <CardContent className="space-y-3">
            {po.poType === "VENDOR" && po.discountAmount.gt(0) && (
              <div className="flex justify-between text-sm">
                <span className="text-muted">Discount{po.discountType === "PERCENTAGE" ? " (" + po.discountValue.toString() + "%)" : ""}</span>
                <span className="font-medium tabular-nums text-ink">−₹{formatINR(po.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm"><span className="text-muted">Subtotal</span><span className="font-medium tabular-nums text-ink">{formatINR(po.subtotal)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-muted">GST</span><span className="font-medium tabular-nums text-ink">{formatINR(po.gstAmount)}</span></div>
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <span className="text-sm font-semibold text-ink">Grand Total</span>
              <span className="text-2xl font-semibold tabular-nums text-brand-ink">{formatINR(po.grandTotal)}</span>
            </div>
            <p className="rounded-lg border border-line bg-surface-subtle/60 px-3 py-2 text-xs text-ink-secondary">{po.amountInWords}</p>
            <p className="text-[11px] text-muted">Tax treatment: {po.taxTreatment ?? "auto"} · Place of supply: {po.placeOfSupplyStateCode ?? "—"}</p>
            <div className="flex items-center gap-2 border-t border-line pt-3 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-success" /> Calculated server-side using decimal arithmetic.
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Line Items</CardTitle><span className="text-xs text-muted">{(latest?.items.length ? latest.items : po.draftItems).length} lines</span></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["#", "Item / Description", "SKU", "Qty", "Unit", "Rate", "Tax%", "Amount", "Term"]}>
            {(latest?.items.length ? latest.items : po.draftItems).map((i, idx) => (
              <tr key={idx} className="hover:bg-surface-hover">
                <td className="px-4 py-3 text-xs text-muted">{i.lineNo}</td>
                <td className="px-4 py-3 font-medium text-ink">{i.description}</td>
                <td className="px-4 py-3 font-mono text-xs text-muted">{i.sku ?? "—"}</td>
                <td className="px-4 py-3 text-right tabular-nums text-ink-secondary">{i.quantity.toString()}</td>
                <td className="px-4 py-3 text-ink-secondary">{i.unit}</td>
                <td className="px-4 py-3 text-right tabular-nums text-ink-secondary">{formatINR(i.unitRate)}</td>
                <td className="px-4 py-3 text-right text-ink-secondary">{i.taxRate.toString()}%</td>
                <td className="px-4 py-3 text-right font-medium tabular-nums text-ink">{formatINR(i.amount)}</td>
                <td className="px-4 py-3 text-xs text-muted">{[i.subscriptionStartDate ? formatPoDate(i.subscriptionStartDate) : null, i.subscriptionEndDate ? formatPoDate(i.subscriptionEndDate) : null].filter(Boolean).join(" to ") || i.subscriptionTerm || "—"} · Auto-renew: {i.autoRenew ? "On" : "Off"}</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Immutable Revisions & Archived PDFs</CardTitle><FileText className="h-4 w-4 text-muted-light" /></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Revision", "PO Number", "Reason", "Template", "PDF", "SHA-256"]}>
            {po.revisions.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted">No issued revisions yet. Approve this PO to allocate its official number.</td></tr>
            ) : po.revisions.map((r) => (
              <tr key={r.id} className="hover:bg-surface-hover">
                <td className="px-4 py-3 font-semibold text-ink">{r.revisionLabel}</td>
                <td className="px-4 py-3 font-mono text-xs text-brand-ink">{r.poNumber}</td>
                <td className="px-4 py-3 text-xs text-ink-secondary">{r.revisionReason ?? "Initial issue"}</td>
                <td className="px-4 py-3 text-xs text-muted">{r.templateVersion}</td>
                <td className="px-4 py-3 text-xs">
                  {r.document?.status === "READY" ? (
                    <div className="flex gap-3">
                      <a href={`/api/documents/${r.document.id}`} className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"><Download className="h-3.5 w-3.5" /> Download</a>
                      <a href={`/api/documents/${r.document.id}?inline=true`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"><ExternalLink className="h-3.5 w-3.5" /> View</a>
                    </div>
                  ) : <Badge tone="amber">{r.document?.status ?? "PENDING"}</Badge>}
                </td>
                <td className="px-4 py-3 font-mono text-[10px] text-muted-light">{r.document?.sha256.slice(0, 16) ?? "—"}…</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Attachments</CardTitle><Paperclip className="h-4 w-4 text-muted-light" /></CardHeader>
          <CardContent className="space-y-2">
            {attachments.length === 0 ? <p className="text-sm text-muted">No attachments.</p> : attachments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3 text-sm">
                <a href={`/api/attachments/${a.id}`} className="inline-flex min-w-0 items-center gap-2 font-medium text-brand-ink hover:underline">
                  <FileText className="h-4 w-4 shrink-0" /><span className="truncate">{a.originalFilename}</span>
                </a>
                <span className="font-mono text-[10px] text-muted-light">{a.mimeType} · {a.sha256.slice(0, 12)}…</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Approval & Audit History</CardTitle><History className="h-4 w-4 text-muted-light" /></CardHeader>
          <CardContent className="space-y-2.5">
            {po.approvals.length === 0 ? <p className="text-sm text-muted">No approval actions yet.</p> : po.approvals.map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2 text-xs last:border-0 last:pb-0">
                <span className="text-ink-secondary"><strong className="text-ink">{statusLabel(a.action)}</strong> by {a.actor?.name ?? "system"}{a.comment ? ` — ${a.comment}` : ""}</span>
                <span className="tabular-nums text-muted-light">{a.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
