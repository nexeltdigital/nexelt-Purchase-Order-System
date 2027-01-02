"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Dialog, DialogContent, DialogDescription, DialogTitle, Input, Label } from "@/components/ui/primitives";
import { addAnnualSubscriptionEndDate, isSubscriptionEndBeforeStart } from "@/lib/subscription-dates";

import type { DiscountInput } from "@/lib/finance";
import { noDiscount, PoFinancialSummary } from "@/components/po-financial-summary";

interface EditableLine {
  description: string; sku: string; quantity: string; unit: string; unitRate: string;
  taxRate: string; subscriptionStartDate: string; subscriptionEndDate: string;
  subscriptionTerm: string;
}

export function PoRevisionDialog({ poId, open, onOpenChange }: {
  poId: string; open: boolean; onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [discount, setDiscount] = useState<DiscountInput>(noDiscount);
  const [reason, setReason] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [deliveryDue, setDeliveryDue] = useState("");
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [base, setBase] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled=false;
    fetch(`/api/po/${poId}`).then((r) => r.json()).then(({ po }) => {
      if(cancelled)return;
      setError("");
      const latest=po.revisions?.[0];
      const source=latest?.items??po.draftItems??[];
      setBase(po);
      setDiscount({ discountType: po.discountType ?? "NONE", discountValue: String(po.discountValue ?? "0") });
      setPaymentTerms(latest?.paymentTerms??po.paymentTerms ?? "Net 30");
      setDeliveryDue(String(latest?.deliveryDue??po.deliveryDue??"").slice(0,10));
      setLines(source.map((i: Record<string, unknown>) => ({
        description: String(i.description ?? ""), sku: String(i.sku ?? ""),
        quantity: String(i.quantity ?? "1"), unit: String(i.unit ?? "Seat"),
        unitRate: String(i.unitRate ?? "0.00"), taxRate: String(i.taxRate ?? "18.00"),
        subscriptionStartDate: i.subscriptionStartDate ? String(i.subscriptionStartDate).slice(0, 10) : "",
        subscriptionEndDate: i.subscriptionEndDate ? String(i.subscriptionEndDate).slice(0, 10) : "",
        subscriptionTerm: String(i.subscriptionTerm ?? "Annual"),
      })));
    }).catch(() => {if(!cancelled)setError("Could not load PO details")});
    return ()=>{cancelled=true};
  }, [open, poId]);

  async function submit() {
    if (!base || !reason.trim() || busyRef.current) return;
    const badDates = lines.findIndex((l) => isSubscriptionEndBeforeStart(l.subscriptionStartDate, l.subscriptionEndDate));
    if (badDates >= 0) {
      setError(`Line ${badDates + 1}: Subscription end date cannot be earlier than the start date.`);
      return;
    }
    busyRef.current = true;
    setBusy(true); setError("");
    const input = {
      ...(base.poType === "VENDOR" ? discount : {}),
      poType: base.poType, customerId: base.customerId, vendorId: base.vendorId,
      poDate: base.poDate ? String(base.poDate).slice(0, 10) : new Date().toISOString().slice(0, 10),
      deliveryDue, paymentTerms, currency: base.currency,
      servicePlatform: base.servicePlatform, tenantAccountId: base.tenantAccountId,
      orderAction: base.orderAction, domain: base.domain, notes: base.notes,
      items: lines.map((l, i) => ({
        lineNo: i + 1, description: l.description, sku: l.sku || null,
        quantity: l.quantity, unit: l.unit, unitRate: l.unitRate, taxRate: l.taxRate,
        subscriptionStartDate: l.subscriptionStartDate || null,
        subscriptionEndDate: l.subscriptionEndDate || null,
        subscriptionTerm: l.subscriptionTerm || null,
      })),
    };
    try {
    const res = await fetch(`/api/po/${poId}/revision`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reason.trim(), input }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) { setError(data.error ? `${data.error} ${JSON.stringify(data.issues ?? "")}` : "Revision failed"); return; }
    onOpenChange(false); setReason(""); router.refresh();
    }catch{setError("Unable to confirm revision. Refresh and check revision history before retrying.")}finally{busyRef.current=false;setBusy(false)}
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Create New Revision</DialogTitle>
        <DialogDescription className="text-xs leading-5 text-muted">
          Original base PO number, original revision and archived PDF are permanently preserved. Totals are recalculated server-side.
        </DialogDescription>
        {error && <Alert tone="red" className="mt-3"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="rev-reason">Revision reason *</Label><Input id="rev-reason" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <div><Label htmlFor="rev-due">Delivery Due</Label><Input id="rev-due" type="date" value={deliveryDue} onChange={(e) => setDeliveryDue(e.target.value)} /></div>
          <div><Label htmlFor="rev-terms">Payment Terms</Label><Input id="rev-terms" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} /></div>
        </div>
        <div className="mt-4 space-y-3">
          {lines.map((l, i) => (
            <div key={i} className="rounded-xl border border-line bg-surface-subtle/40 p-3">
              <p className="mb-2 text-xs font-semibold text-ink-secondary">Line {i + 1}</p>
              <div className="grid gap-2 sm:grid-cols-4">
                <div className="sm:col-span-4"><Label>Description</Label><Input value={l.description} onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} /></div>
                <div><Label>Qty</Label><Input value={l.quantity} onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, quantity: e.target.value } : x))} /></div>
                <div><Label>Unit Rate</Label><Input value={l.unitRate} onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, unitRate: e.target.value } : x))} /></div>
                <div><Label>Tax %</Label><Input value={l.taxRate} onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, taxRate: e.target.value } : x))} /></div>
                <div><Label>Term</Label><Input value={l.subscriptionTerm} onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, subscriptionTerm: e.target.value } : x))} /></div>
                <div>
                  <Label htmlFor={`rev-sub-start-${i}`}>Subscription Start</Label>
                  <Input id={`rev-sub-start-${i}`} type="date" value={l.subscriptionStartDate}
                    onChange={(e) => {
                      const startDate = e.target.value;
                      setLines((p) => p.map((x, j) => j === i ? {
                        ...x,
                        subscriptionStartDate: startDate,
                        subscriptionEndDate: startDate ? addAnnualSubscriptionEndDate(startDate) ?? "" : "",
                      } : x));
                    }} />
                </div>
                <div>
                  <Label htmlFor={`rev-sub-end-${i}`}>Subscription End</Label>
                  <Input id={`rev-sub-end-${i}`} type="date" value={l.subscriptionEndDate}
                    onChange={(e) => setLines((p) => p.map((x, j) => j === i ? { ...x, subscriptionEndDate: e.target.value } : x))} />
                </div>
              </div>
            </div>
          ))}
        </div>
        {base?.poType === "VENDOR" && (
          <div className="mt-4 border-t border-line pt-4">
            <PoFinancialSummary poType="VENDOR" customerId={String(base.customerId)} vendorId={String(base.vendorId)}
              items={lines} discount={discount} onChange={setDiscount} disabled={busy} />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button size="sm" disabled={busy || !base || !reason.trim()} onClick={submit}>{busy ? "Creating..." : "Create Revision"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
