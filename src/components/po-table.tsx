"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, X, ArrowUpRight, FileText } from "lucide-react";
import { Badge, DataTable, Input, Select, Card, CardHeader, CardTitle, CardContent } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface PoRow {
  id: string;
  poType: string;
  status: string;
  basePoNumber: string | null;
  poDate: string | null;
  grandTotal: string;
  customer: { name: string };
  vendor: { name: string } | null;
  customerPoRef: { kind: string; originalPoNumber: string | null; placeholderPoNumber: string | null } | null;
  currentRevisionNo: number;
}

const STATUS_TONE = {
  DRAFT: "slate",
  PENDING_APPROVAL: "amber",
  CHANGES_REQUESTED: "amber",
  REJECTED: "red",
  APPROVED: "green",
  CANCELLED: "red",
} as const;
const TABS = [
  { value: "", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING_APPROVAL", label: "Pending Approval" },
  { value: "CHANGES_REQUESTED", label: "Changes Requested" },
  { value: "REJECTED", label: "Rejected" },
  { value: "APPROVED", label: "Approved" },
  { value: "CANCELLED", label: "Cancelled" },
];

export function PoTable({ rows, title = "Purchase Orders", defaultStatus = "", defaultType = "" }: {
  rows: PoRow[]; title?: string; defaultStatus?: string; defaultType?: string;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(defaultStatus);
  const [type, setType] = useState(defaultType);
  const filtered = useMemo(() => rows.filter((r) => {
    if (status && r.status !== status) return false;
    if (type && r.poType !== type) return false;
    const needle = q.toLowerCase();
    return !needle || [r.basePoNumber, r.customer.name, r.vendor?.name, r.customerPoRef?.originalPoNumber, r.customerPoRef?.placeholderPoNumber]
      .some((v) => v?.toLowerCase().includes(needle));
  }), [rows, q, status, type]);
  const hasFilters = Boolean(q || status || type);

  return (
    <Card>
      <CardHeader className="gap-4">
        <div className="flex items-center gap-2">
          <CardTitle>{title}</CardTitle>
          <span className="rounded-full border border-line bg-surface-subtle px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted">{filtered.length}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-light" />
            <Input className="pl-9" placeholder="PO no, customer, vendor..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search purchase orders" />
          </div>
          <Select className="w-full sm:w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by PO type">
            <option value="">All PO types</option>
            <option value="VENDOR">Vendor Purchase Order</option>
            <option value="INTERNAL_PLACEHOLDER">Internal Customer PO</option>
          </Select>
          {hasFilters && (
            <button type="button" onClick={() => { setQ(""); setStatus(""); setType(""); }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted hover:bg-surface-subtle hover:text-ink">
              <X className="h-3.5 w-3.5" /> Clear
            </button>
          )}
        </div>
      </CardHeader>

      <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2.5 sm:px-6" role="tablist" aria-label="Filter by status">
        {TABS.map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={status === t.value} onClick={() => setStatus(t.value)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              status === t.value ? "bg-brand-soft text-brand-ink" : "text-muted hover:bg-surface-subtle hover:text-ink",
            )}>
            {t.label}
          </button>
        ))}
      </div>

      <CardContent className="p-0">
        <DataTable headers={["PO Number", "Type", "PO Date", "Customer", "Vendor / Party", "Customer PO Ref", "Total (INR)", "Status", ""]}>
          {filtered.length === 0 ? (
            <tr><td colSpan={9} className="px-4 py-14 text-center">
              <FileText className="mx-auto h-8 w-8 text-muted-light" />
              <p className="mt-3 text-sm font-medium text-ink">No purchase orders found</p>
              <p className="mt-1 text-xs text-muted">Try adjusting your search or filters.</p>
            </td></tr>
          ) : filtered.map((r) => (
            <tr key={r.id} className="group transition-colors hover:bg-surface-hover">
              <td className="whitespace-nowrap px-4 py-3 font-medium">
                <Link href={`/purchase-orders/${r.id}`} className="text-brand-ink hover:underline">{r.basePoNumber ?? "DRAFT (unassigned)"}</Link>
                {r.currentRevisionNo > 1 && <span className="ml-1.5 rounded border border-line bg-surface-subtle px-1.5 py-0.5 text-[10px] text-muted">Rev {String(r.currentRevisionNo).padStart(2, "0")}</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">{r.poType === "VENDOR" ? "Vendor Purchase Order" : "Internal Customer PO"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted">{r.poDate ?? "—"}</td>
              <td className="px-4 py-3 text-ink-secondary">{r.customer.name}</td>
              <td className="px-4 py-3 text-muted">{r.vendor?.name ?? r.customer.name}</td>
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted">{r.customerPoRef?.placeholderPoNumber ?? r.customerPoRef?.originalPoNumber ?? "—"}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-ink">{Number(r.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
              <td className="whitespace-nowrap px-4 py-3"><Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE] ?? "slate"}>{r.status.replace(/_/g, " ")}</Badge></td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                <Link href={`/purchase-orders/${r.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-brand-ink" aria-label={`Open ${r.basePoNumber ?? "draft"}`}>
                  Open <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </td>
            </tr>
          ))}
        </DataTable>
      </CardContent>
    </Card>
  );
}
