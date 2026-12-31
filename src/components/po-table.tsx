"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, DataTable, Input, Select, Card, CardHeader, CardTitle, CardContent } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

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

const STATUS_TONE = { DRAFT: "slate", PENDING_APPROVAL: "amber", APPROVED: "green", CANCELLED: "red" } as const;

export function PoTable({ rows, title = "Purchase Orders", defaultStatus = "", defaultType = "" }: {
  rows: PoRow[]; title?: string; defaultStatus?: string; defaultType?: string;
}) {
  const router = useRouter();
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title} <span className="ml-1 text-xs font-normal text-slate-400">({filtered.length})</span></CardTitle>
        <div className="flex flex-wrap gap-2">
          <div className="relative w-56"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input className="pl-8" placeholder="PO no, customer, vendor..." value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option><option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved / Issued</option><option value="CANCELLED">Cancelled</option>
          </Select>
          <Select className="w-48" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All PO types</option>
            <option value="VENDOR">Vendor PO (PO-...)</option>
            <option value="INTERNAL_PLACEHOLDER">Internal Placeholder (INT-...)</option>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <DataTable headers={["PO Number", "Type", "Date", "Customer", "Vendor / Party", "Customer PO Ref", "Total (INR)", "Status"]}>
          {filtered.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">No purchase orders match the current filters.</td></tr>
            : filtered.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3 font-medium text-blue-700">
                  <Link href={`/purchase-orders/${r.id}`}>{r.basePoNumber ?? "DRAFT (unassigned)"}</Link>
                  {r.currentRevisionNo > 1 && <span className="ml-1 text-xs text-slate-400">Rev {String(r.currentRevisionNo).padStart(2, "0")}</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">{r.poType === "VENDOR" ? "Vendor PO" : "Internal Placeholder"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{r.poDate ? r.poDate.slice(0, 10) : "—"}</td>
                <td className="px-4 py-3">{r.customer.name}</td>
                <td className="px-4 py-3 text-slate-600">{r.vendor?.name ?? r.customer.name}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">{r.customerPoRef?.placeholderPoNumber ?? r.customerPoRef?.originalPoNumber ?? "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{Number(r.grandTotal).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                <td className="whitespace-nowrap px-4 py-3"><Badge tone={STATUS_TONE[r.status as keyof typeof STATUS_TONE] ?? "slate"}>{r.status.replace("_", " ")}</Badge></td>
              </tr>
            ))}
        </DataTable>
      </CardContent>
    </Card>
  );
}
