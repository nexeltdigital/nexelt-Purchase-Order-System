"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, Send, Calculator, Upload, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { SearchableSelect, type SelectOption } from "@/components/searchable-select";
import type { TotalsResult } from "@/lib/finance";

interface CustomerChoice extends SelectOption {
  gstin?: string | null; stateCode?: string | null; tenantAccountId?: string | null; domain?: string | null;
}
interface VendorChoice extends SelectOption { gstin?: string | null; stateCode?: string | null; }
interface ProductChoice extends SelectOption { sku?: string; unit?: string; rate?: string; taxRate?: string; platform?: string; }

interface LineItem {
  lineNo: number; description: string; sku: string; quantity: string; unit: string;
  unitRate: string; taxRate: string; subscriptionStartDate: string; subscriptionEndDate: string;
  subscriptionTerm: string; autoRenew: boolean;
}

function emptyLine(lineNo: number): LineItem {
  return {
    lineNo, description: "", sku: "", quantity: "1", unit: "Seat", unitRate: "0.00", taxRate: "18.00",
    subscriptionStartDate: "", subscriptionEndDate: "", subscriptionTerm: "Annual", autoRenew: false,
  };
}

function todayIso(): string { return new Date().toISOString().slice(0, 10); }
function plusDays(days: number): string {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PoWizard({ customers, vendors, products, orderActions, enabled }: {
  customers: CustomerChoice[]; vendors: VendorChoice[]; products: ProductChoice[];
  orderActions: SelectOption[]; enabled: boolean;
}) {
  const router = useRouter();
  const [poType, setPoType] = useState<"VENDOR" | "INTERNAL_PLACEHOLDER">("VENDOR");
  const [customerId, setCustomerId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [availability, setAvailability] = useState<"ORIGINAL" | "PLACEHOLDER">("PLACEHOLDER");
  const [originalPoNumber, setOriginalPoNumber] = useState("");
  const [originalPoDate, setOriginalPoDate] = useState("");
  const [placeholderSource, setPlaceholderSource] = useState("EMAIL");
  const [sourceReference, setSourceReference] = useState("");
  const [poDate, setPoDate] = useState(todayIso());
  const [deliveryDue, setDeliveryDue] = useState(plusDays(2));
  const [paymentTerms, setPaymentTerms] = useState("Net 30");
  const [currency] = useState("INR");
  const [servicePlatform, setServicePlatform] = useState("");
  const [tenantAccountId, setTenantAccountId] = useState("");
  const [orderAction, setOrderAction] = useState("");
  const [domain, setDomain] = useState("");
  const [taxTreatment, setTaxTreatment] = useState("");
  const [placeOfSupplyStateCode, setPlaceOfSupplyStateCode] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<LineItem[]>([emptyLine(1)]);
  const [totals, setTotals] = useState<TotalsResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [customerPoAttachment, setCustomerPoAttachment] = useState<File | null>(null);

  const customer = useMemo(() => customers.find((c) => c.value === customerId), [customers, customerId]);
  const vendor = useMemo(() => vendors.find((v) => v.value === vendorId), [vendors, vendorId]);

  function selectCustomer(id: string) {
    setCustomerId(id);
    const chosen = customers.find((c) => c.value === id);
    if (!chosen) return;
    if (!placeOfSupplyStateCode) setPlaceOfSupplyStateCode(chosen.stateCode ?? "");
    if (!tenantAccountId && chosen.tenantAccountId) setTenantAccountId(chosen.tenantAccountId);
    if (!domain && chosen.domain) setDomain(chosen.domain);
  }

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/po/calculate", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taxTreatment: taxTreatment || undefined, items }),
        });
        if (res.ok && !cancelled) setTotals(await res.json());
      } catch { /* totals shown after server save */ }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [items, taxTreatment]);

  function updateLine(index: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((l, i) => i === index ? { ...l, ...patch } : l));
  }

  function applyProduct(index: number, sku: string) {
    const p = products.find((x) => x.sku === sku);
    if (!p) return;
    updateLine(index, {
      description: p.label, sku: p.sku ?? "", unit: p.unit ?? "Seat",
      unitRate: p.rate ?? "0.00", taxRate: p.taxRate ?? "18.00",
    });
    if (!servicePlatform && p.platform) setServicePlatform(p.platform);
  }

  function buildPayload() {
    return {
      poType,
      customerId,
      vendorId: poType === "VENDOR" ? vendorId : null,
      customerPoAvailability: availability,
      originalPoNumber: availability === "ORIGINAL" ? originalPoNumber : null,
      originalPoDate: availability === "ORIGINAL" && originalPoDate ? originalPoDate : null,
      placeholderSource: availability === "PLACEHOLDER" ? placeholderSource : null,
      sourceReference: sourceReference || null,
      poDate, deliveryDue, paymentTerms, currency,
      servicePlatform: servicePlatform || null,
      tenantAccountId: tenantAccountId || null,
      orderAction: orderAction || null,
      domain: domain || null,
      taxTreatment: taxTreatment || null,
      placeOfSupplyStateCode: placeOfSupplyStateCode || null,
      notes: notes || null,
      items: items.map((l, i) => ({
        lineNo: i + 1, description: l.description, sku: l.sku || null,
        quantity: l.quantity, unit: l.unit, unitRate: l.unitRate, taxRate: l.taxRate,
        subscriptionStartDate: l.subscriptionStartDate || null,
        subscriptionEndDate: l.subscriptionEndDate || null,
        subscriptionTerm: l.subscriptionTerm || null,
        autoRenew: l.autoRenew,
      })),
    };
  }

  async function save(submit: boolean) {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/po", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ? `${data.error}: ${JSON.stringify(data.issues ?? "")}` : "Could not save"); return; }
      if (customerPoAttachment) {
        const form = new FormData();
        form.set("file", customerPoAttachment);
        form.set("purchaseOrderId", data.id);
        form.set("kind", "ORIGINAL_CUSTOMER_PO");
        await fetch("/api/attachments", { method: "POST", body: form });
      }
      if (submit) {
        const sub = await fetch(`/api/po/${data.id}/submit`, { method: "POST" });
        if (!sub.ok) { setError("Draft saved, but submission failed"); router.push(`/purchase-orders/${data.id}`); return; }
      }
      router.push(`/purchase-orders/${data.id}`);
      router.refresh();
    } catch {
      setError("Network error while saving");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Create Purchase Order</h1>
          <p className="text-sm text-slate-500">Official PO numbers are allocated server-side only upon Master Admin approval. Drafts carry no official number.</p>
        </div>
        <Badge tone="amber">DRAFT — UNASSIGNED NUMBER</Badge>
      </div>

      {!enabled && <div className="flex items-center gap-2 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800"><AlertCircle className="h-4 w-4" />Your role does not permit creating purchase orders.</div>}
      {error && <div className="flex items-center gap-2 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700" role="alert"><AlertCircle className="h-4 w-4" />{error}</div>}

      <Card><CardHeader><CardTitle>1 · Order Type & Parties</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><Label>PO Type</Label><Select value={poType} onChange={(e) => setPoType(e.target.value as typeof poType)} disabled={!enabled}>
          <option value="VENDOR">Vendor PO — PO-[VND]-[YY]-[NNNNN]</option>
          <option value="INTERNAL_PLACEHOLDER">Internal Customer PO Reference — INT-[SRC]-[YY]-[NNNNN]</option>
        </Select></div>
        <div><Label>End Customer *</Label><SearchableSelect options={customers} value={customerId} onChange={selectCustomer} placeholder="Search customer..." /></div>
        {poType === "VENDOR" && <div><Label>Vendor / Distributor *</Label><SearchableSelect options={vendors} value={vendorId} onChange={setVendorId} placeholder="Search vendor..." /></div>}
        <div><Label>Place of Supply (State Code)</Label><Input value={placeOfSupplyStateCode} onChange={(e) => setPlaceOfSupplyStateCode(e.target.value)} placeholder="e.g. 24" maxLength={2} /></div>
        <div><Label>Tax Treatment</Label><Select value={taxTreatment} onChange={(e) => setTaxTreatment(e.target.value)}>
          <option value="">Auto-determine from GST state codes</option>
          <option value="IGST">IGST (inter-state)</option>
          <option value="CGST_SGST">CGST + SGST (intra-state)</option>
          <option value="GST">IGST/GST (generic)</option>
          <option value="ZERO_RATED">Zero-rated / Exempt</option>
        </Select></div>
        <div className="text-xs text-slate-500 sm:col-span-2">
          <p>Customer GSTIN: <span className="font-medium text-slate-800">{customer?.sublabel || "—"}</span></p>
          <p>Vendor GSTIN: <span className="font-medium text-slate-800">{poType === "VENDOR" ? vendor?.sublabel || "—" : "N/A"}</span></p>
        </div>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>2 · Customer PO Reference</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div><Label>Customer PO Availability</Label><Select value={availability} onChange={(e) => setAvailability(e.target.value as typeof availability)}>
          <option value="ORIGINAL">Original customer PO available</option>
          <option value="PLACEHOLDER">Placeholder internal reference required</option>
        </Select></div>
        {availability === "ORIGINAL" ? <>
          <div><Label>Original Customer PO Number *</Label><Input value={originalPoNumber} onChange={(e) => setOriginalPoNumber(e.target.value)} placeholder="Customer's PO reference" /></div>
          <div><Label>Original PO Date</Label><Input type="date" value={originalPoDate} onChange={(e) => setOriginalPoDate(e.target.value)} /></div>
          <div><Label>Upload Original Customer PO (PDF/JPG/PNG)</Label><Input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setCustomerPoAttachment(e.target.files?.[0] ?? null)} /></div>
        </> : <>
          <div><Label>Placeholder Source *</Label><Select value={placeholderSource} onChange={(e) => setPlaceholderSource(e.target.value)}>
            <option value="EMAIL">EMAIL — INT-EMAIL-[YY]-[NNNNN]</option>
            <option value="REN">REN — INT-REN-[YY]-[NNNNN]</option>
            <option value="SO">SO — INT-SO-[YY]-[NNNNN]</option>
          </Select></div>
          <div><Label>Source Reference (Email ID / Renewal / SO)</Label><Input value={sourceReference} onChange={(e) => setSourceReference(e.target.value)} placeholder="Optional traceability reference" /></div>
        </>}
      </CardContent></Card>

      <Card><CardHeader><CardTitle>3 · Order Details & End Customer Reference</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><Label>PO Date *</Label><Input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} /></div>
        <div><Label>Delivery Due *</Label><Input type="date" value={deliveryDue} onChange={(e) => setDeliveryDue(e.target.value)} /></div>
        <div><Label>Payment Terms *</Label><Input value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Net 30" /></div>
        <div><Label>Currency</Label><Input value={currency} disabled /></div>
        <div><Label>Service / Platform</Label><Input value={servicePlatform} onChange={(e) => setServicePlatform(e.target.value)} placeholder="Microsoft 365 (CSP)" /></div>
        <div><Label>Tenant / Account ID</Label><Input value={tenantAccountId} onChange={(e) => setTenantAccountId(e.target.value)} placeholder="acme-corp.onmicrosoft.com" /></div>
        <div><Label>Order Action</Label><Select value={orderAction} onChange={(e) => setOrderAction(e.target.value)}>
          <option value="">Select action</option>{orderActions.map((a) => <option key={a.value} value={a.label}>{a.label}</option>)}
        </Select></div>
        <div><Label>Domain</Label><Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="domain.com" /></div>
        <div className="sm:col-span-2 lg:col-span-4"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>4 · Line Items</CardTitle><Button variant="outline" size="sm" onClick={() => setItems((p) => [...p, emptyLine(p.length + 1)])} disabled={!enabled}><Plus className="h-4 w-4" /> Add line</Button></CardHeader>
        <CardContent className="space-y-4">
          {items.map((line, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Line {idx + 1}</span>
                {items.length > 1 && <Button variant="ghost" size="sm" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}><Trash2 className="h-3.5 w-3.5 text-red-600" />Remove</Button>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="lg:col-span-3"><Label>Item / Description *</Label><Input value={line.description} onChange={(e) => updateLine(idx, { description: e.target.value })} placeholder="Microsoft 365 Business Standard (domain.com)" /></div>
                <div><Label>Product / SKU</Label><Select value={line.sku} onChange={(e) => applyProduct(idx, e.target.value)}>
                  <option value="">Custom SKU</option>{products.map((p) => <option key={p.sku} value={p.sku}>{p.sku} — {p.label}</option>)}
                </Select></div>
                <div><Label>SKU Code</Label><Input value={line.sku} onChange={(e) => updateLine(idx, { sku: e.target.value })} /></div>
                <div><Label>Unit</Label><Input value={line.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })} /></div>
                <div><Label>Quantity *</Label><Input value={line.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} inputMode="decimal" /></div>
                <div><Label>Unit Rate (INR) *</Label><Input value={line.unitRate} onChange={(e) => updateLine(idx, { unitRate: e.target.value })} inputMode="decimal" /></div>
                <div><Label>Tax % *</Label><Input value={line.taxRate} onChange={(e) => updateLine(idx, { taxRate: e.target.value })} inputMode="decimal" /></div>
                <div><Label>Subscription Start</Label><Input type="date" value={line.subscriptionStartDate} onChange={(e) => updateLine(idx, { subscriptionStartDate: e.target.value })} /></div>
                <div><Label>Subscription End</Label><Input type="date" value={line.subscriptionEndDate} onChange={(e) => updateLine(idx, { subscriptionEndDate: e.target.value })} /></div>
                <div><Label>Term</Label><Input value={line.subscriptionTerm} onChange={(e) => updateLine(idx, { subscriptionTerm: e.target.value })} placeholder="Annual" /></div>
                <div className="flex items-end pb-2"><label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={line.autoRenew} onChange={(e) => updateLine(idx, { autoRenew: e.target.checked })} />Auto-renew</label></div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card><CardHeader><CardTitle>Server-Calculated Financial Summary</CardTitle><Calculator className="h-4 w-4 text-slate-400" /></CardHeader>
        <CardContent className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-[240px] space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="font-medium tabular-nums">{totals?.subtotal ?? "—"}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">GST</span><span className="font-medium tabular-nums">{totals?.gstAmount ?? "—"}</span></div>
            <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold"><span>Grand Total</span><span className="tabular-nums text-blue-700">{totals?.grandTotal ?? "—"}</span></div>
            <p className="pt-1 text-xs text-slate-500">{totals?.amountInWords ?? ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => save(false)} disabled={busy || !enabled}><Save className="h-4 w-4" /> Save Draft</Button>
            <Button onClick={() => save(true)} disabled={busy || !enabled}><Send className="h-4 w-4" /> Save & Submit for Approval</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
