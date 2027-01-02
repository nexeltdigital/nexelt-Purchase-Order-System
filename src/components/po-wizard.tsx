"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Save, Send, Calculator, AlertCircle, ShieldCheck, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { SearchableSelect, type SelectOption } from "@/components/searchable-select";
import type { DiscountInput } from "@/lib/finance";
import { noDiscount, PoFinancialSummary } from "@/components/po-financial-summary";
import { addAnnualSubscriptionEndDate, isSubscriptionEndBeforeStart } from "@/lib/subscription-dates";

interface CustomerChoice extends SelectOption {
  gstin?: string | null; tenantAccountId?: string | null; domain?: string | null;
}
interface VendorChoice extends SelectOption { gstin?: string | null; }
interface ProductChoice extends SelectOption { sku?: string; unit?: string; rate?: string; taxRate?: string; platform?: string; }

interface LineItem {
  lineNo: number; description: string; sku: string; quantity: string; unit: string;
  unitRate: string; taxRate: string; subscriptionStartDate: string; subscriptionEndDate: string;
  subscriptionTerm: string; existingLineId?: string;
}

function emptyLine(lineNo: number): LineItem {
  return {
    lineNo, description: "", sku: "", quantity: "1", unit: "Seat", unitRate: "0.00", taxRate: "18.00",
    subscriptionStartDate: "", subscriptionEndDate: "", subscriptionTerm: "Annual",
  };
}

function todayIso(): string { return new Date().toISOString().slice(0, 10); }
function plusDays(days: number): string {
  const d = new Date(); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function Section({ step, title, description, children }: {
  step: string; title: string; description?: string; children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="items-start">
        <div className="flex items-start gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-brand-ink">{step}</span>
          <div>
            <CardTitle>{title}</CardTitle>
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

interface InitialDraft extends DiscountInput {
 id:string;poType:"VENDOR"|"INTERNAL_PLACEHOLDER";customerId:string;vendorId:string;
 poDate:string;deliveryDue:string;
 paymentTerms:string;currency:string;servicePlatform:string;tenantAccountId:string;orderAction:string;domain:string;
 notes:string;items:LineItem[];
}
const subscribe = () => () => {};
export function PoWizard({ customers, vendors, products, orderActions, enabled:permitted,initial, editMode }: {
 initial?:InitialDraft;
 editMode?: "pending" | "changes";
  customers: CustomerChoice[]; vendors: VendorChoice[]; products: ProductChoice[];
  orderActions: SelectOption[]; enabled: boolean;
}) {
  const router = useRouter();
  const hydrated=useSyncExternalStore(subscribe,()=>true,()=>false);
  const enabled=permitted&&hydrated;
  const savingRef = useRef(false);
  const [poType, setPoType] = useState<"VENDOR" | "INTERNAL_PLACEHOLDER">(initial?.poType ?? "VENDOR");
  const [customerId, setCustomerId] = useState(initial?.customerId ?? "");
  const [vendorId, setVendorId] = useState(initial?.vendorId ?? "");
  const [poDate, setPoDate] = useState(initial?.poDate ?? todayIso());
  const [deliveryDue, setDeliveryDue] = useState(initial?.deliveryDue ?? plusDays(2));
  const [paymentTerms, setPaymentTerms] = useState(initial?.paymentTerms ?? "Net 30");
  const currency=initial?.currency??"INR";
  const editId = editMode ? initial?.id : undefined;
  const draftId=useRef(editId ?? initial?.id);
  const [invalid,setInvalid]=useState<Record<string,string>>({});
  const [servicePlatform, setServicePlatform] = useState(initial?.servicePlatform ?? "");
  const [tenantAccountId, setTenantAccountId] = useState(initial?.tenantAccountId ?? "");
  const [orderAction, setOrderAction] = useState(initial?.orderAction ?? "");
  const [domain, setDomain] = useState(initial?.domain ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [items, setItems] = useState<LineItem[]>(initial?.items ?? [emptyLine(1)]);
  const [discount, setDiscount] = useState<DiscountInput>(initial
    ? { discountType: initial.discountType, discountValue: initial.discountValue } : noDiscount);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const customer = useMemo(() => customers.find((c) => c.value === customerId), [customers, customerId]);
  const vendor = useMemo(() => vendors.find((v) => v.value === vendorId), [vendors, vendorId]);

  function selectCustomer(id: string) {
    setCustomerId(id);
    const chosen = customers.find((c) => c.value === id);
    if (!chosen) return;
    setTenantAccountId(chosen.tenantAccountId??"");
    setDomain(chosen.domain??"");
  }

  function updateLine(index: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((l, i) => i === index ? { ...l, ...patch } : l));
  }

  function applyProduct(index: number, sku: string) {
    const p = products.find((x) => x.sku === sku);
    if (!p) {updateLine(index,{sku:""});return;}
    updateLine(index, {
      description: p.label, sku: p.sku ?? "", unit: p.unit ?? "Seat",
      unitRate: p.rate ?? "0.00", taxRate: p.taxRate ?? "18.00",
    });
    if (!servicePlatform && p.platform) setServicePlatform(p.platform);
  }

  function buildPayload() {
    return {
      poType,
      ...(poType === "VENDOR" ? discount : {}),
      customerId,
      vendorId: poType === "VENDOR" ? vendorId : null,
      poDate, deliveryDue, paymentTerms, currency,
      servicePlatform: servicePlatform || null,
      tenantAccountId: tenantAccountId || null,
      orderAction: orderAction || null,
      domain: domain || null,
      notes: notes || null,
      items: items.map((l, i) => ({
        lineNo: i + 1, description: l.description, sku: l.sku || null,
        quantity: l.quantity, unit: l.unit, unitRate: l.unitRate, taxRate: l.taxRate,
        subscriptionStartDate: l.subscriptionStartDate || null,
        subscriptionEndDate: l.subscriptionEndDate || null,
        subscriptionTerm: l.subscriptionTerm || null,
        existingLineId: l.existingLineId ?? null,
      })),
    };
  }

  async function save(submit: boolean) {
    if (savingRef.current || busy || !enabled) return;
    const errors:Record<string,string>={};
    if(!customer)errors.customer="Select an active customer.";
    if(poType==="VENDOR"&&!vendor)errors.vendor="Select an active vendor.";
    items.forEach((item,i)=>{
      if(item.description.trim().length<2)errors[i]="Enter a description of at least two characters.";
      if(isSubscriptionEndBeforeStart(item.subscriptionStartDate,item.subscriptionEndDate))
        errors[`end-${i}`]="Subscription end date cannot be earlier than the start date.";
    });
    setInvalid(errors);
    if(Object.keys(errors).length){setError("Complete the required fields.");window.scrollTo({top:0});return}
    savingRef.current = true;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(draftId.current?"/api/po/"+draftId.current:"/api/po", {
        method: draftId.current?"PUT":"POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const data = await res.json();
      if (!res.ok) {setError(data.issues?.map((issue:{path:string[];message:string})=>issue.path.join(" ")+" — "+issue.message).join(", ")||data.error||"Could not save draft.");return}
      draftId.current=data.id;
      if (editMode === "pending") {
        router.replace(`/purchase-orders/${data.id}?saved=edited`);
        return;
      }
      if (editMode === "changes") {
        if (submit) {
          const sub = await fetch(`/api/po/${data.id}/resubmit`, { method: "POST" });
          if (!sub.ok) { setError("Corrections saved. Resubmission failed. "+((await sub.json()).error??"Try again.")); return; }
        }
        router.replace(`/purchase-orders/${data.id}?saved=${submit?"resubmitted":"corrected"}`);
        return;
      }
      if (submit) {
        const sub = await fetch(`/api/po/${data.id}/submit`, { method: "POST" });
        if (!sub.ok) { setError("Draft saved. Submission failed. "+((await sub.json()).error??"Try again.")); return; }
      }
      router.replace(`/purchase-orders/${data.id}?saved=${submit?"submitted":"draft"}`);
    } catch {
      setError("Unable to confirm the save. Check the draft list before retrying.");
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {editMode === "pending" ? "Edit Purchase Order (Pending Approval)" : editMode === "changes" ? "Correct & Resubmit Purchase Order" : initial ? "Edit Draft" : "Create Purchase Order"}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            {editMode === "pending"
              ? "Saving keeps this PO in Pending Approval. Explicit Master Admin approval is required before an official number is allocated."
              : editMode === "changes"
                ? "Correct the PO returned for changes, then resubmit it for explicit Master Admin approval."
                : "Official PO numbers are allocated server-side only upon Master Admin approval. Drafts carry no official number."}
          </p>
        </div>
        <Badge tone="amber">{editMode === "pending" ? "PENDING APPROVAL" : editMode === "changes" ? "CHANGES REQUESTED" : "DRAFT"} · UNASSIGNED NUMBER</Badge>
      </div>

      {!permitted && <Alert tone="amber"><AlertCircle className="h-4 w-4 shrink-0" />You are not authorized to edit this purchase order.</Alert>}
      {error && <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(300px,3fr)]">
        <div className="min-w-0 space-y-5">
          <Section step="1" title="Order Type & Parties" description="Select the document family and GST parties.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><Label htmlFor="po-type" required>PO Type</Label>
                <Select id="po-type" value={poType} onChange={(e) => { setPoType(e.target.value as typeof poType); setDiscount(noDiscount); }} disabled={!enabled}>
                  <option value="VENDOR">Vendor Purchase Order</option>
                  <option value="INTERNAL_PLACEHOLDER">Internal Customer PO</option>
                </Select>
                <p className="mt-1.5 text-xs text-muted">PO number will be generated automatically upon approval.</p>
              </div>
              <div className={poType === "VENDOR" ? undefined : "sm:col-span-2"}><Label>End Customer *</Label><SearchableSelect options={customers} value={customerId} onChange={selectCustomer} placeholder="Search customer..." disabled={!enabled} /><p className="text-xs text-danger">{invalid.customer}</p></div>
              {poType === "VENDOR" && <div><Label>Vendor / Distributor *</Label><SearchableSelect options={vendors} value={vendorId} onChange={setVendorId} placeholder="Search vendor..." disabled={!enabled} /><p className="text-xs text-danger">{invalid.vendor}</p></div>}
            </div>
            <div className="mt-4 grid gap-2 rounded-lg border border-line bg-surface-subtle/60 p-3 text-xs sm:grid-cols-2">
              <p className="text-muted">Customer GSTIN: <span className="font-medium text-ink">{customer?.gstin || "—"}</span></p>
              <p className="text-muted">Vendor GSTIN: <span className="font-medium text-ink">{poType === "VENDOR" ? vendor?.gstin || "—" : "N/A"}</span></p>
            </div>
          </Section>

          <Section step="2" title="Order Details & End Customer Reference" description="Dates, billing terms and subscription metadata.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><Label htmlFor="po-date">PO Date *</Label><Input id="po-date" type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} disabled={!enabled} /></div>
              <div><Label htmlFor="delivery-due">Delivery Due *</Label><Input id="delivery-due" type="date" value={deliveryDue} onChange={(e) => setDeliveryDue(e.target.value)} disabled={!enabled} /></div>
              <div><Label htmlFor="payment-terms">Payment Terms *</Label><Input id="payment-terms" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="Net 30" disabled={!enabled} /></div>
              <div><Label htmlFor="currency">Currency</Label><Input id="currency" value={currency} disabled /></div>
              <div><Label htmlFor="platform">Service / Platform</Label><Input id="platform" value={servicePlatform} onChange={(e) => setServicePlatform(e.target.value)} placeholder="Microsoft 365 (CSP)" disabled={!enabled} /></div>
              <div><Label htmlFor="tenant">Tenant / Account ID</Label><Input id="tenant" value={tenantAccountId} onChange={(e) => setTenantAccountId(e.target.value)} placeholder="acme-corp.onmicrosoft.com" disabled={!enabled} /></div>
              <div><Label htmlFor="order-action">Order Action</Label>
                <Select id="order-action" value={orderAction} onChange={(e) => setOrderAction(e.target.value)} disabled={!enabled}>
                  <option value="">Select action</option>{orderActions.map((a) => <option key={a.value} value={a.label}>{a.label}</option>)}
                </Select></div>
              <div><Label htmlFor="domain">Domain</Label><Input id="domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="domain.com" disabled={!enabled} /></div>
              <div className="sm:col-span-2"><Label htmlFor="notes">Notes</Label><Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!enabled} /></div>
            </div>
          </Section>

          <Card>
            <CardHeader>
              <div className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-brand-ink">3</span>
                <div><CardTitle>Line Items</CardTitle><p className="mt-0.5 text-xs text-muted">Amounts and GST are calculated server-side with decimal precision.</p></div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setItems((p) => [...p, emptyLine(p.length + 1)])} disabled={!enabled}>
                <Plus className="h-4 w-4" /> Add line
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {items.map((line, idx) => (
                <div key={idx} className="rounded-xl border border-line bg-surface-subtle/30 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink-secondary">Line {idx + 1}</span>
                    {items.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} disabled={!enabled}>
                        <Trash2 className="h-3.5 w-3.5 text-danger" /> Remove
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="lg:col-span-2"><Label>Item / Description *</Label><Input value={line.description} onChange={(e) => updateLine(idx, { description: e.target.value })} placeholder="Microsoft 365 Business Standard (domain.com)" disabled={!enabled} /><p className="text-xs text-danger">{invalid[idx]}</p></div>
                    <div><Label htmlFor={`sku-${idx}`}>Product / SKU</Label><Select id={`sku-${idx}`} value={line.sku} onChange={(e) => applyProduct(idx, e.target.value)} disabled={!enabled}>
                      <option value="">Custom SKU</option>{products.map((p) => <option key={p.sku} value={p.sku}>{p.sku} — {p.label}</option>)}
                    </Select></div>
                    <div><Label>SKU Code</Label><Input aria-label="SKU Code" value={line.sku} onChange={(e) => updateLine(idx, { sku: e.target.value })} disabled={!enabled} /></div>
                    <div><Label>Quantity *</Label><Input value={line.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} inputMode="decimal" disabled={!enabled} /></div>
                    <div><Label>Unit</Label><Input value={line.unit} onChange={(e) => updateLine(idx, { unit: e.target.value })} disabled={!enabled} /></div>
                    <div><Label>Unit Rate (INR) *</Label><Input value={line.unitRate} onChange={(e) => updateLine(idx, { unitRate: e.target.value })} inputMode="decimal" disabled={!enabled} /></div>
                    <div><Label>Tax % *</Label><Input value={line.taxRate} onChange={(e) => updateLine(idx, { taxRate: e.target.value })} inputMode="decimal" disabled={!enabled} /></div>
                    <div>
                      <Label htmlFor={`sub-start-${idx}`}>Subscription Start</Label>
                      <Input id={`sub-start-${idx}`} type="date" value={line.subscriptionStartDate}
                        onChange={(e) => {
                          const startDate = e.target.value;
                          updateLine(idx, {
                            subscriptionStartDate: startDate,
                            subscriptionEndDate: startDate ? addAnnualSubscriptionEndDate(startDate) ?? "" : "",
                          });
                        }} disabled={!enabled} className="min-w-0" />
                    </div>
                    <div>
                      <Label htmlFor={`sub-end-${idx}`}>Subscription End</Label>
                      <Input id={`sub-end-${idx}`} type="date" value={line.subscriptionEndDate}
                        onChange={(e) => updateLine(idx, { subscriptionEndDate: e.target.value })}
                        disabled={!enabled} className="min-w-0" />
                      <p className="text-xs text-danger">{invalid[`end-${idx}`]}</p>
                    </div>
                    <div className="lg:col-span-2"><Label>Term</Label><Input value={line.subscriptionTerm} onChange={(e) => updateLine(idx, { subscriptionTerm: e.target.value })} placeholder="Annual" disabled={!enabled} /></div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-brand" />
                <CardTitle>Financial Summary</CardTitle>
              </div>
              <Badge tone="blue">SERVER-CALCULATED</Badge>
            </CardHeader>
            <CardContent className="space-y-5">
              <PoFinancialSummary poType={poType} customerId={customerId} vendorId={vendorId}
                items={items} discount={discount} onChange={setDiscount} disabled={!enabled || busy} />
              {error&&<p role="alert" className="text-sm text-danger">{error}</p>}
              <div className="space-y-2 border-t border-line pt-4">
                {editMode === "pending" ? (
                  <Button className="w-full" onClick={() => save(false)} disabled={busy || !enabled}>
                    <Save className="h-4 w-4" /> {busy ? "Working..." : "Save Changes (Keep Pending Approval)"}
                  </Button>
                ) : editMode === "changes" ? (
                  <>
                    <Button className="w-full" onClick={() => save(true)} disabled={busy || !enabled}>
                      <Send className="h-4 w-4" /> {busy ? "Working..." : "Save & Resubmit for Approval"}
                    </Button>
                    <Button variant="outline" className="w-full" onClick={() => save(false)} disabled={busy || !enabled}>
                      <Save className="h-4 w-4" /> Save Changes
                    </Button>
                  </>
                ) : (
                  <>
                    <Button className="w-full" onClick={() => save(true)} disabled={busy || !enabled}>
                      <Send className="h-4 w-4" /> {busy ? "Working..." : "Save & Submit for Approval"}
                    </Button>
                    <Button variant="outline" className="w-full" onClick={() => save(false)} disabled={busy || !enabled}>
                      <Save className="h-4 w-4" /> Save Draft
                    </Button>
                  </>
                )}
                <Button variant="ghost" disabled={busy} onClick={()=>router.push(initial?"/purchase-orders/"+initial.id:"/purchase-orders")}>Cancel</Button>
              </div>

              <div className="rounded-lg border border-line bg-surface-subtle/60 p-3 text-xs text-muted space-y-2">
                <p className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /><span>Official numbering happens only after Master Admin approval.</span></p>
                <p className="flex items-start gap-2"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" /><span>Issued snapshots and PDFs are immutable and permanently retained.</span></p>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
