import Decimal from "decimal.js";

// Authoritative financial arithmetic: decimal only, HALF_UP to 2 decimals.
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type TaxTreatment = "IGST" | "CGST_SGST" | "GST" | "ZERO_RATED";

export interface LineFinancialInput {
  quantity: string | number | Decimal;
  unitRate: string | number | Decimal;
  taxRate: string | number | Decimal;
  taxTreatment?: TaxTreatment;
}

export interface LineFinancialResult {
  amount: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalTaxAmount: string;
  lineTotal: string;
  taxTreatment: TaxTreatment;
}

export interface TotalsResult {
  subtotal: string;
  gstAmount: string;
  grandTotal: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  amountInWords: string;
}

const TWO = new Decimal("2");
const HUNDRED = new Decimal("100");

export function money(value: string | number | Decimal): Decimal {
  return new Decimal(value || "0").toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Exact Indian currency grouping from decimal string: 47,500.00 / 1,23,45,678.90 */
export function formatINR(value: string | number | Decimal): string {
  const fixed = money(value).toFixed(2);
  const negative = fixed.startsWith("-");
  const [intPart = "0", fracPart = "00"] = fixed.replace(/^-/, "").split(".");
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const grouped = rest
    ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}`
    : last3;
  return `${negative ? "-" : ""}${grouped}.${fracPart}`;
}

export function formatTaxRate(value: string | number | Decimal): string {
  return `${new Decimal(value || "0").toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)}%`;
}

/**
 * Determine GST treatment from validated state codes and place of supply.
 * Never inferred solely from the vendor's registered address.
 */
export function determineTaxTreatment(params: {
  supplierStateCode?: string | null;
  placeOfSupplyStateCode?: string | null;
  taxRate: string | number | Decimal;
  explicitTreatment?: TaxTreatment | null;
}): TaxTreatment {
  if (params.explicitTreatment) {
    if (new Decimal(params.taxRate || "0").isZero()) return "ZERO_RATED";
    return params.explicitTreatment;
  }
  if (new Decimal(params.taxRate || "0").isZero()) return "ZERO_RATED";
  const supplier = params.supplierStateCode?.trim().toUpperCase();
  const place = params.placeOfSupplyStateCode?.trim().toUpperCase();
  if (!supplier || !place) return "GST";
  return supplier === place ? "CGST_SGST" : "IGST";
}

/** Line Amount = Quantity × Unit Rate; GST = taxable × rate; all rounded HALF_UP to 2dp. */
export function calculateLine(input: LineFinancialInput): LineFinancialResult {
  const qty = new Decimal(input.quantity || "0");
  const rate = new Decimal(input.unitRate || "0");
  const taxRate = new Decimal(input.taxRate || "0");
  const amount = money(qty.times(rate));
  const taxableAmount = amount;
  const treatment = input.taxTreatment ?? (taxRate.isZero() ? "ZERO_RATED" : "GST");
  const totalTax = money(taxableAmount.times(taxRate).div(HUNDRED));

  let cgst = new Decimal("0.00");
  let sgst = new Decimal("0.00");
  let igst = new Decimal("0.00");

  if (treatment === "IGST") {
    igst = totalTax;
  } else if (treatment === "CGST_SGST") {
    cgst = money(totalTax.div(TWO));
    // Residual paise assigned to SGST so CGST + SGST === totalTax exactly.
    sgst = money(totalTax.minus(cgst));
  } else if (treatment === "GST") {
    igst = totalTax; // Displayed as "IGST/GST" when place of supply is unconfirmed
  }

  return {
    amount: amount.toFixed(2),
    taxableAmount: taxableAmount.toFixed(2),
    cgstAmount: cgst.toFixed(2),
    sgstAmount: sgst.toFixed(2),
    igstAmount: igst.toFixed(2),
    totalTaxAmount: totalTax.toFixed(2),
    lineTotal: money(amount.plus(totalTax)).toFixed(2),
    taxTreatment: treatment,
  };
}

export function calculateTotals(lines: LineFinancialResult[]): TotalsResult {
  let subtotal = new Decimal("0.00");
  let cgst = new Decimal("0.00");
  let sgst = new Decimal("0.00");
  let igst = new Decimal("0.00");
  let gst = new Decimal("0.00");

  for (const l of lines) {
    subtotal = subtotal.plus(l.amount);
    cgst = cgst.plus(l.cgstAmount);
    sgst = sgst.plus(l.sgstAmount);
    igst = igst.plus(l.igstAmount);
    gst = gst.plus(l.totalTaxAmount);
  }

  subtotal = money(subtotal);
  gst = money(gst);
  const grandTotal = money(subtotal.plus(gst));

  return {
    subtotal: subtotal.toFixed(2),
    gstAmount: gst.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
    cgstAmount: money(cgst).toFixed(2),
    sgstAmount: money(sgst).toFixed(2),
    igstAmount: money(igst).toFixed(2),
    amountInWords: amountInWordsIndian(grandTotal),
  };
}

const ONES = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigitsWords(n: number, hyphenate = true): string {
  if (n < 20) return ONES[n] ?? "Zero";
  const ten = Math.floor(n / 10);
  const rem = n % 10;
  if (!rem) return TENS[ten] ?? "";
  return hyphenate ? `${TENS[ten]}-${ONES[rem]}` : `${TENS[ten]} ${ONES[rem]}`;
}

function threeDigitsWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rem) parts.push(twoDigitsWords(rem));
  return parts.join(" ");
}

/** Indian numbering: Crore, Lakh, Thousand, Hundred; Rupees and Paise. */
export function amountInWordsIndian(value: string | number | Decimal): string {
  const d = money(value);
  if (d.isNegative()) return `Minus ${amountInWordsIndian(d.abs())}`;
  const rupees = d.trunc().toNumber();
  const paise = d.minus(d.trunc()).times(100).round().toNumber();

  if (!rupees && !paise) return "Zero Rupees Only";

  const groups: Array<{ divisor: number; label: string }> = [
    { divisor: 10000000, label: "Crore" },
    { divisor: 100000, label: "Lakh" },
    { divisor: 1000, label: "Thousand" },
    { divisor: 1, label: "" },
  ];

  let remaining = rupees;
  const words: string[] = [];
  for (const g of groups) {
    const chunk = Math.floor(remaining / g.divisor);
    if (chunk > 0) {
      words.push(`${threeDigitsWords(chunk)}${g.label ? " " + g.label : ""}`);
      remaining -= chunk * g.divisor;
    }
  }

  const rupeePart = `${words.join(" ") || "Zero"} Rupees`;
  if (!paise) return `${rupeePart} Only`;
  if (rupees === 0) return `${twoDigitsWords(paise, false)} Paise Only`;
  return `${rupeePart} and ${twoDigitsWords(paise, false)} Paise Only`;
}

/** Reference sample: 50 × 950.00 @ 18% => 47,500.00 / 8,550.00 / 56,050.00 */
export function calculateOrder(lines: LineFinancialInput[]): {
  lines: LineFinancialResult[];
  totals: TotalsResult;
} {
  const computed = lines.map(calculateLine);
  return { lines: computed, totals: calculateTotals(computed) };
}
