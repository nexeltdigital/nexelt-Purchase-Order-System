"use client";

import { useEffect, useState } from "react";
import { Alert, Input, Label, Select } from "@/components/ui/primitives";
import type { DiscountInput, DiscountType, TotalsResult } from "@/lib/finance";

export const noDiscount: DiscountInput = { discountType: "NONE", discountValue: "0" };

export function PoFinancialSummary({
  poType, customerId, vendorId, items, discount, onChange, disabled,
}: {
  poType: "VENDOR" | "INTERNAL_PLACEHOLDER";
  customerId: string;
  vendorId: string;
  items: { quantity: string; unitRate: string; taxRate: string; description: string }[];
  discount: DiscountInput;
  onChange: (discount: DiscountInput) => void;
  disabled: boolean;
}) {
  const vendor = poType === "VENDOR";
  const active = vendor && discount.discountType !== "NONE";
  const [totals, setTotals] = useState<TotalsResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      setTotals(null);
      setError("");
      if (!items.length || items.some((i) => i.description.trim().length < 2)) return;
      try {
        const response = await fetch("/api/po/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            poType, customerId: customerId || null, vendorId: vendor ? vendorId || null : null,
            ...(vendor ? discount : {}),
            items: items.map(({ quantity, unitRate, taxRate }) => ({ quantity, unitRate, taxRate })),
          }),
        });
        const result = await response.json();
        if (stale) return;
        if (!response.ok) setError(result.issues?.[0]?.message ?? result.error ?? "Check the amounts.");
        else setTotals(result.totals);
      } catch {
        if (!stale) setError("Unable to calculate totals.");
      }
    }, 250);
    return () => { clearTimeout(timer); stale = true; };
  }, [items, poType, customerId, vendorId, vendor, discount]);

  return (
    <div className="space-y-3">
      {vendor && (
        <>
          <div>
            <Label htmlFor="discount-type">Discount Type</Label>
            <Select id="discount-type" value={discount.discountType} disabled={disabled}
              onChange={(e) => onChange({ discountType: e.target.value as DiscountType, discountValue: "0" })}>
              <option value="NONE">No Discount</option>
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED">Fixed Amount (INR)</option>
            </Select>
          </div>
          {active && (
            <div>
              <Label htmlFor="discount-value">{discount.discountType === "PERCENTAGE" ? "Discount (%)" : "Discount (INR)"}</Label>
              <Input id="discount-value" inputMode="decimal" value={discount.discountValue} disabled={disabled}
                onChange={(e) => onChange({ ...discount, discountValue: e.target.value })} />
            </div>
          )}
        </>
      )}
      <div className="space-y-2.5 text-sm">
        {active && <>
          <div className="flex justify-between gap-3"><span className="text-muted">Original Amount</span><span className="tabular-nums">{totals?.originalSubtotal ?? "—"}</span></div>
          <div className="flex justify-between gap-3"><span className="text-muted">Discount</span><span className="tabular-nums">{totals ? "−" + totals.discountAmount : "—"}</span></div>
        </>}
        <div className="flex justify-between gap-3"><span className="text-muted">Subtotal</span><span className="font-medium tabular-nums text-ink">{totals?.subtotal ?? "—"}</span></div>
        <div className="flex justify-between gap-3"><span className="text-muted">GST</span><span className="font-medium tabular-nums text-ink">{totals?.gstAmount ?? "—"}</span></div>
        <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
          <span className="font-semibold text-ink">Grand Total</span>
          <span className="text-xl font-semibold tabular-nums text-brand-ink">{totals?.grandTotal ?? "—"}</span>
        </div>
        <p className="pt-1 text-xs leading-5 text-muted">{totals?.amountInWords ?? ""}</p>
      </div>

      {error && <Alert tone="red">{error}</Alert>}
    </div>
  );
}
