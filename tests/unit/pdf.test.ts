import { describe, expect, it } from "vitest";
import { renderPoPdf, taxLabel } from "@/lib/pdf/po-pdf";
import { norm, pdfText } from "../helpers/pdf-text";
import type { PoPdfSnapshot } from "@/lib/po-types";

function baseSnapshot(overrides: Partial<PoPdfSnapshot> = {}): PoPdfSnapshot {
  const company = {
    name: "Nexelt Digital Private Limited",
    addressLines: ["B-509, Titanium Heights,", "Opp. Vodafone House, Corporate Road,", "Prahladnagar, Ahmedabad - 380015,", "Gujarat, India."],
    city: "Ahmedabad", state: "Gujarat", pinCode: "380015", country: "India",
    phone: "+91 812 867 1233", gstin: "24AAFCN8884R1ZF",
    pdfFooterText: "Approved electronically by the purchasing team.\nNo handwritten signature is needed.",
  };
  const customer = {
    name: "Acme Pvt Ltd", addressLines: ["[Customer Address Line 1]", "[City, State, PIN]"],
    city: "Ahmedabad", state: "Gujarat", pinCode: "380015", country: "India",
    gstin: "24ABCDE1234F1Z5", billingEmail: "ap@acme.example",
  };
  return {
    poType: "VENDOR",
    poNumber: "PO-RED-26-00418",
    poDate: "31-Dec-2026",
    deliveryDue: "02-Jan-2027",
    paymentTerms: "Net 30",
    currency: "INR",
    company,
    vendor: {
      name: "Redington Limited",
      addressLines: ["C/O. Proconnect Supply Chain Solution Ltd", "No.79, Kilmudalambudu Panpakkam Village", "Gummidipundi, Thiruvallur District"],
      city: "Chennai", state: "Tamilnadu", pinCode: "601206", country: "India",
      gstin: "33AABCR0347P1ZA",
    },
    customer,
    orderReference: {
      endCustomerName: "Acme Pvt Ltd", endCustomerGstin: "24ABCDE1234F1Z5",
      customerPoRef: "INT-EMAIL-26-00418", servicePlatform: "Microsoft 365 (CSP)",
      tenantAccountId: "acme-corp.onmicrosoft.com", orderAction: "New Subscription / Annual Commitment",
      domain: "domain.com", isPlaceholder: false,
    },
    items: [{
      lineNo: 1, description: "Microsoft 365 Business Standard (domain.com)", sku: "M365-BUS-STD-A",
      quantity: "50", unit: "Seat", unitRate: "950.00", taxRate: "18.00",
      amount: "47500.00", taxTreatment: "IGST", cgstAmount: "0.00", sgstAmount: "0.00",
      igstAmount: "8550.00", totalTaxAmount: "8550.00", lineTotal: "56050.00",
      subscriptionTerm: "Annual", autoRenew: false,
    }],
    financial: {
      subtotal: "47500.00", gstAmount: "8550.00", grandTotal: "56050.00",
      cgstAmount: "0.00", sgstAmount: "0.00", igstAmount: "8550.00",
      amountInWords: "Fifty-Six Thousand Fifty Rupees Only",
    },
    approval: {
      approved: true, revisionLabel: "Rev 01", templateVersion: "VENDOR-PO-1.0",
      poType: "VENDOR", isPlaceholder: false,
    },
    ...overrides,
  };
}

describe("Reference PDF fidelity", () => {
  it("renders Type A vendor PO with every reference field and corrected totals", async () => {
    const pdf = await renderPoPdf(baseSnapshot());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const text = pdfText(pdf);
    for (const expected of [
      "PURCHASE ORDER", "PO Number", "PO-RED-26-00418", "PO Date", "31-Dec-2026",
      "Delivery Due", "02-Jan-2027", "Payment Terms", "Net 30", "Currency", "INR",
      "BUYER (BILL TO)", "VENDOR (SUPPLIER)", "Nexelt Digital Private Limited", "Redington Limited",
      "GST NO: 24AAFCN8884R1ZF", "GST NO: 33AABCR0347P1ZA",
      "END CUSTOMER & ORDER REFERENCE", "End Customer Name", "End Customer GSTIN",
      "Customer PO Ref", "INT-EMAIL-26-00418", "Service / Platform", "Microsoft 365 (CSP)",
      "Tenant / Account ID", "acme-corp.onmicrosoft.com", "Order Action", "Domain", "domain.com",
      "Item / Description", "SKU", "M365-BUS-STD-A", "Qty", "Unit", "Rate", "Tax%", "Amount",
      "Term: Annual", "Subtotal:", "47,500.00",
      "IGST/GST 18%:", "8,550.00", "GRAND TOTAL:", "56,050.00", "Amount in Words:",
      "Fifty-Six Thousand Fifty Rupees Only",
      "Approved electronically by the purchasing team. No handwritten signature is needed.",
    ]) {
      expect(norm(text), `missing ${expected}`).toContain(norm(expected));
    }
    expect(norm(text)).not.toContain(norm("47,500.45"));
    expect(norm(text)).not.toContain(norm("56,050.56"));
    expect(norm(text)).not.toContain(norm("INTERNAL PLACEHOLDER REFERENCE"));
    expect(norm(text)).not.toContain(norm("Auto-renew"));
    expect(norm(text)).not.toContain(norm("Discount"));
  });

  it("labels internal customer POs without the red disclosure banner", async () => {
    const snapshot = baseSnapshot({
      poType: "INTERNAL_PLACEHOLDER", poNumber: "INT-EMAIL-26-00418", deliveryDue: "31-Dec-2026",
      orderReference: { ...baseSnapshot().orderReference, customerPoRef: "INT-EMAIL-26-00418", isPlaceholder: true },
      approval: { ...baseSnapshot().approval, poType: "INTERNAL_PLACEHOLDER", isPlaceholder: true, templateVersion: "INTERNAL-PO-1.0" },
    });
    const text = norm(pdfText(await renderPoPdf(snapshot)));
    expect(text).toContain(norm("INT-EMAIL-26-00418"));
    expect(text).toContain(norm("31-Dec-2026"));
    expect(text).toContain(norm("BUYER (BILL TO)"));
    expect(text).toContain(norm("VENDOR (SUPPLIER)"));
    expect(text).toContain(norm("Acme Pvt Ltd"));
    expect(text).toContain(norm("Email: ap@acme.example"));
    expect(text).toContain(norm("INTERNAL CUSTOMER PO"));
    expect(text).not.toContain(norm("INTERNAL PLACEHOLDER REFERENCE"));
    expect(text).not.toContain(norm("Auto-renew"));
    expect(text).not.toContain(norm("Discount"));
    expect(text).not.toContain(norm("END CUSTOMER & ORDER REFERENCE")); // Type B has no separate end-customer block
    expect(text).toContain(norm("56,050.00"));
    expect(text).toContain(norm("Approved electronically by the purchasing team. No handwritten signature is needed."));
  });

  it("omits approval footer and adds watermark on draft preview", async () => {
    const snapshot = baseSnapshot({ approval: { ...baseSnapshot().approval, approved: false } });
    const text = norm(pdfText(await renderPoPdf(snapshot, { isDraftPreview: true })));
    expect(text).toContain(norm("DRAFT - NOT APPROVED"));
    expect(text).not.toContain(norm("Approved electronically"));
  });

  it("uses only the saved declaration, once after the last line and totals", async () => {
    const snapshot = baseSnapshot();
    snapshot.company.pdfFooterText = "Signed digitally by finance.\nReference approval ABC.";
    snapshot.items = Array.from({ length: 45 }, (_, i) => ({
      ...snapshot.items[0]!, lineNo: i + 1, description: "Subscription " + (i + 1),
    }));
    snapshot.notes = "Delivery instructions. ".repeat(80);
    const pdf = await renderPoPdf(snapshot);
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(1);
    const text = norm(pdfText(pdf));
    expect(text.split(norm(snapshot.company.pdfFooterText))).toHaveLength(2);
    expect(text.indexOf(norm("Signed digitally"))).toBeGreaterThan(text.lastIndexOf(norm("Delivery instructions.")));
    expect(text).not.toContain(norm("Physical Signature is not required"));
  });

  it("omits the declaration for legacy snapshots, blank settings and explicitly requested previews", async () => {
    const snapshot = baseSnapshot();
    const preview = norm(pdfText(await renderPoPdf(snapshot, { isDraftPreview: true })));
    expect(preview).toContain(norm("DRAFT - NOT APPROVED"));
    expect(preview).not.toContain(norm("Approved electronically"));
    for (const value of [undefined, "  "]) {
      snapshot.company.pdfFooterText = value;
      const text = norm(pdfText(await renderPoPdf(snapshot)));
      expect(text).not.toContain(norm("Physical Signature is not required"));
      expect(text).not.toContain(norm("Approved electronically"));
    }
  });

  it("prints both subscription dates in the existing term line without layout changes", async () => {
    const snapshot = baseSnapshot({
      items: [{
        ...baseSnapshot().items[0]!,
        subscriptionStartDate: "02-Jan-2027",
        subscriptionEndDate: "01-Jan-2028",
      }],
    });
    const text = norm(pdfText(await renderPoPdf(snapshot)));
    expect(text).toContain(norm("Term: 02-Jan-2027 to 01-Jan-2028"));
  });

  it("labels CGST/SGST and zero-rated GST correctly", () => {
    const snap = baseSnapshot({ items: [{ ...baseSnapshot().items[0]!, taxTreatment: "CGST_SGST" }] });
    expect(taxLabel(snap)).toBe("CGST 9% + SGST 9%");
    expect(taxLabel(baseSnapshot({ items: [{ ...baseSnapshot().items[0]!, taxTreatment: "ZERO_RATED" }] }))).toBe("Zero-Rated GST");
  });
});
