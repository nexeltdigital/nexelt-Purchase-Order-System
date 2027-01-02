import { describe, expect, it } from "vitest";
import {
  amountInWordsIndian, calculateLine, calculateOrder, calculateTotals,
  determineTaxTreatment, resolvePoTax, formatINR, formatTaxRate,
} from "@/lib/finance";

describe("Decimal financial arithmetic", () => {
  it("reproduces the authoritative reference sample (correcting the PDF's wrong sample totals)", () => {
    const { lines, totals } = calculateOrder([{
      quantity: "50", unitRate: "950.00", taxRate: "18.00", taxTreatment: "IGST",
    }]);
    expect(lines[0]!.amount).toBe("47500.00");
    expect(lines[0]!.totalTaxAmount).toBe("8550.00");
    expect(lines[0]!.lineTotal).toBe("56050.00");
    expect(totals.subtotal).toBe("47500.00");
    expect(totals.gstAmount).toBe("8550.00");
    expect(totals.grandTotal).toBe("56050.00");
    expect(formatINR(totals.subtotal)).toBe("47,500.00");
    expect(formatINR(totals.gstAmount)).toBe("8,550.00");
    expect(formatINR(totals.grandTotal)).toBe("56,050.00");
    expect(totals.amountInWords).toBe("Fifty-Six Thousand Fifty Rupees Only");
  });

  it("formats Indian grouping for large amounts without floating point errors", () => {
    expect(formatINR("12345678.90")).toBe("1,23,45,678.90");
    expect(formatINR("99999.99")).toBe("99,999.99");
    expect(formatINR("100000.00")).toBe("1,00,000.00");
    expect(formatINR("0.05")).toBe("0.05");
  });

  it("uses HALF_UP rounding to 2 decimal places", () => {
    const line = calculateLine({ quantity: "1", unitRate: "100.005", taxRate: "18", taxTreatment: "IGST" });
    expect(line.amount).toBe("100.01");
    expect(line.totalTaxAmount).toBe("18.00"); // 100.01 × 18% = 18.0018 → 18.00
  });

  it("splits intra-state GST into CGST + SGST with exact paise residual", () => {
    const { lines, totals } = calculateOrder([{
      quantity: "3", unitRate: "333.33", taxRate: "18", taxTreatment: "CGST_SGST",
    }]);
    expect(lines[0]!.amount).toBe("999.99");
    expect(lines[0]!.totalTaxAmount).toBe("180.00");
    expect(lines[0]!.cgstAmount).toBe("90.00");
    expect(lines[0]!.sgstAmount).toBe("90.00");
    expect(Number(lines[0]!.cgstAmount) + Number(lines[0]!.sgstAmount)).toBe(180);
    expect(totals.grandTotal).toBe("1179.99");
  });

  it("handles mixed GST rates and zero-rated lines", () => {
    const { totals } = calculateOrder([
      { quantity: "10", unitRate: "100", taxRate: "18", taxTreatment: "IGST" },
      { quantity: "10", unitRate: "100", taxRate: "0", taxTreatment: "ZERO_RATED" },
    ]);
    expect(totals.subtotal).toBe("2000.00");
    expect(totals.gstAmount).toBe("180.00");
    expect(totals.grandTotal).toBe("2180.00");
    expect(calculateTotals([]).grandTotal).toBe("0.00");
  });

  it("determines tax treatment from state codes, never vendor address alone", () => {
    expect(determineTaxTreatment({ supplierStateCode: "33", placeOfSupplyStateCode: "24", taxRate: "18" })).toBe("IGST");
    expect(determineTaxTreatment({ supplierStateCode: "24", placeOfSupplyStateCode: "24", taxRate: "18" })).toBe("CGST_SGST");
    expect(determineTaxTreatment({ supplierStateCode: "24", placeOfSupplyStateCode: null, taxRate: "18" })).toBe("GST");
    expect(determineTaxTreatment({ supplierStateCode: "24", placeOfSupplyStateCode: "24", taxRate: "0" })).toBe("ZERO_RATED");
    expect(formatTaxRate("18")).toBe("18.0%");
  });

  it("renders Indian amount in words including paise", () => {
    expect(amountInWordsIndian("56050.56")).toBe("Fifty-Six Thousand Fifty Rupees and Fifty Six Paise Only");
    expect(amountInWordsIndian("12500000")).toBe("One Crore Twenty-Five Lakh Rupees Only");
    expect(amountInWordsIndian("0.01")).toBe("One Paise Only");
  });
});

describe("automatic PO tax", () => {
  const vendor = { gstin: "27ABCDE1234F1Z5", stateCode: "27" };
  const local = { gstin: "27abcde1234f1z5" };
  const other = { gstin: "24ABCDE1234F1Z5" };
  const mixed = [{ taxRate: "0" }, { taxRate: "18.00" }];

  it("uses both GSTINs and considers taxable lines after a zero-rate line", () => {
    expect(resolvePoTax(vendor, local, mixed).taxTreatment).toBe("CGST_SGST");
    expect(resolvePoTax(vendor, other, mixed)).toEqual({ taxTreatment: "IGST", placeOfSupplyStateCode: "24" });
    expect(resolvePoTax(null, null, [{ taxRate: "0.00" }]).taxTreatment).toBe("ZERO_RATED");
  });

  it("keeps total GST unallocated for missing, invalid or conflicting registrations", () => {
    for (const customer of [null, { stateCode: "24" }, { gstin: "INVALID" }, { ...local, stateCode: "24" }]) {
      expect(resolvePoTax(vendor, customer, mixed)).toEqual({ taxTreatment: "GST", placeOfSupplyStateCode: null });
    }
    const { taxTreatment } = resolvePoTax(null, local, mixed);
    expect(calculateLine({ quantity: "2", unitRate: "100", taxRate: "18", taxTreatment })).toMatchObject({
      taxTreatment: "GST", totalTaxAmount: "36.00", lineTotal: "236.00",
      cgstAmount: "0.00", sgstAmount: "0.00", igstAmount: "0.00",
    });
  });
});

describe("pre-tax vendor discount", () => {
  const lines = [
    { quantity: "1", unitRate: "100.00", taxRate: "5" },
    { quantity: "2", unitRate: "150.00", taxRate: "18" },
  ];

  it("matches the percentage example and computes words from the net total", () => {
    const { totals } = calculateOrder([{ quantity: "1", unitRate: "2340", taxRate: "18" }],
      { discountType: "PERCENTAGE", discountValue: "2.5" });
    expect(totals).toMatchObject({
      originalSubtotal: "2340.00", discountAmount: "58.50", subtotal: "2281.50",
      gstAmount: "410.67", grandTotal: "2692.17", amountInWords: amountInWordsIndian("2692.17"),
    });
  });

  it.each([["FIXED", "10.00"], ["PERCENTAGE", "2.5"]] as const)(
    "allocates a %s discount before computing each GST rate", (discountType, discountValue) => {
      const order = calculateOrder(lines, { discountType, discountValue });
      expect(order.lines.map(l => [l.taxableAmount, l.totalTaxAmount])).toEqual([["97.50","4.88"], ["292.50","52.65"]]);
      expect(order.totals).toMatchObject({ subtotal: "390.00", gstAmount: "57.53", grandTotal: "447.53" });
    },
  );

  it("reconciles fractional paise, including zero and fully discounted lines", () => {
    const small = ["0", "0.01", "0.01", "0.01"].map(unitRate => ({ ...lines[0]!, unitRate }));
    const order = calculateOrder(small, { discountType: "FIXED", discountValue: "0.02" });
    expect(order.lines.map(l => l.taxableAmount)).toEqual(["0.00", "0.00", "0.00", "0.01"]);
    expect(calculateOrder(lines, { discountType: "PERCENTAGE", discountValue: "100" }).totals.grandTotal).toBe("0.00");
    expect(calculateOrder(lines, { discountType: "FIXED", discountValue: "400" }).totals.grandTotal).toBe("0.00");
    expect(calculateOrder(lines).totals).toMatchObject({ discountType: "NONE", discountAmount: "0.00", grandTotal: "459.00" });
  });

  it.each([["FIXED", "400.01"], ["FIXED", "1.001"], ["FIXED", "-1"], ["PERCENTAGE", "100.01"], ["PERCENTAGE", "-1"]] as const)(
    "rejects invalid %s %s", (discountType, discountValue) => {
      expect(() => calculateOrder(lines, { discountType, discountValue })).toThrow();
    },
  );
});
