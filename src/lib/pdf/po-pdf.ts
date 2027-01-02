import PDFDocument from "pdfkit";
import type { PartySnapshot, PoPdfSnapshot } from "@/lib/po-types";
import { formatINR, formatTaxRate } from "@/lib/finance";

const BLUE = "#1D4ED8";
const DARK = "#1F2937";
const MUTED = "#4B5563";
const LINE = "#CBD5E1";
const LIGHT = "#F8FAFC";
const RED = "#B91C1C";

const MARGIN = 40;
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const COLS = {
  num: { x: MARGIN, w: 24 },
  description: { x: MARGIN + 24, w: 202 },
  sku: { x: MARGIN + 226, w: 80 },
  qty: { x: MARGIN + 306, w: 32 },
  unit: { x: MARGIN + 338, w: 36 },
  rate: { x: MARGIN + 374, w: 44 },
  tax: { x: MARGIN + 418, w: 34 },
  amount: { x: MARGIN + 452, w: 63 },
} as const;

function compactRate(value: string | number): string {
  const n = Number(value);
  return `${Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

export function taxLabel(snapshot: PoPdfSnapshot): string {
  const treatment = snapshot.items[0]?.taxTreatment ?? "GST";
  const rates = [...new Set(snapshot.items.map((i) => compactRate(i.taxRate)))].join(", ");
  if (treatment === "ZERO_RATED") return "Zero-Rated GST";
  if (treatment === "GST") return "GST " + rates;
  if (treatment === "CGST_SGST") {
    if (rates.includes(",")) return "CGST + SGST";
    const half = snapshot.items[0] ? compactRate(Number(snapshot.items[0].taxRate) / 2) : "0%";
    return `CGST ${half} + SGST ${half}`;
  }
  return `IGST/GST ${rates}`;
}

function drawRule(doc: PDFKit.PDFDocument, y: number, color = LINE) {
  doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).strokeColor(color).lineWidth(0.7).stroke();
}

function drawHeader(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, y: number): number {
  doc.rect(MARGIN, y, CONTENT_WIDTH, 30).fill(BLUE);
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15)
    .text(snapshot.poType === "VENDOR" ? "PURCHASE ORDER" : "INTERNAL CUSTOMER PO", MARGIN, y + 8, { width: CONTENT_WIDTH, align: "center" });
  return y + 40;
}

function drawInfoBlock(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, y: number): number {
  const fields: Array<[string, string]> = [
    ["PO Number", snapshot.poNumber],
    ["PO Date", snapshot.poDate],
    ["Delivery Due", snapshot.deliveryDue],
    ["Payment Terms", snapshot.paymentTerms],
    ["Currency", snapshot.currency],
  ];
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("PO INFORMATION", MARGIN, y);
  y += 15;
  for (const [label, value] of fields) {
    doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(`${label}:`, MARGIN, y, { width: 105 });
    doc.font("Helvetica-Bold").fillColor(DARK).text(value, MARGIN + 105, y, { width: 260 });
    y += 14;
  }
  if (snapshot.approval.revisionLabel && snapshot.approval.revisionLabel !== "Rev 01") {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(RED)
      .text(`Revision: ${snapshot.approval.revisionLabel}`, MARGIN + 370, y - 14, { width: 145, align: "right" });
  }
  return y + 8;
}

function partyLines(party: {
  name: string;
  addressLines: string[];
  city?: string;
  state?: string;
  pinCode?: string | null;
  country?: string;
  phone?: string | null;
  gstin?: string | null;
  email?: string | null;
  apEmail?: string | null;
}): string[] {
  const lines = [party.name, ...party.addressLines];
  const locality = [party.city, party.state, party.pinCode].filter(Boolean).join(", ");
  if (locality) lines.push(locality);
  if (party.country) lines.push(party.country);
  if (party.phone) lines.push(`Phone: ${party.phone}`);
  if (party.gstin) lines.push(`GST NO: ${party.gstin}`);
  if (party.email) lines.push(`Email: ${party.email}`);
  if (party.apEmail && party.apEmail !== party.email) lines.push(`AP Email: ${party.apEmail}`);
  return lines;
}

function drawParties(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, y: number): number {
  const colW = (CONTENT_WIDTH - 24) / 2;
  const leftX = MARGIN;
  const rightX = MARGIN + colW + 24;

  // Type B follows the reference PDF: Nexelt = BUYER (BILL TO),
  // end customer = VENDOR (SUPPLIER).
  const rightParty: PartySnapshot = snapshot.poType === "VENDOR"
    ? snapshot.vendor ?? { name: "", addressLines: [], city: "", state: "" }
    : snapshot.customer;

  drawRule(doc, y);
  y += 8;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(BLUE).text("BUYER (BILL TO)", leftX, y, { width: colW });
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(BLUE).text("VENDOR (SUPPLIER)", rightX, y, { width: colW });
  y += 16;

  const leftLines = partyLines(snapshot.company);
  let rightLines: string[];
  if (snapshot.poType === "VENDOR") {
    rightLines = partyLines(rightParty);
  } else {
    // Type B (reference Page 3): "GSTIN:" and "Email:" labels for the customer block.
    rightLines = [rightParty.name, ...rightParty.addressLines];
    const locality = [rightParty.city, rightParty.state, rightParty.pinCode].filter(Boolean).join(", ");
    if (locality) rightLines.push(locality);
    if (rightParty.country) rightLines.push(rightParty.country);
    if (rightParty.gstin) rightLines.push(`GSTIN: ${rightParty.gstin}`);
    const email = rightParty.email ?? rightParty.billingEmail ?? snapshot.orderReference.customerBillingEmail;
    if (email) rightLines.push(`Email: ${email}`);
    if (rightParty.apEmail && rightParty.apEmail !== email) rightLines.push(`AP Email: ${rightParty.apEmail}`);
  }
  const rowCount = Math.max(leftLines.length, rightLines.length);
  const startY = y;
  for (let i = 0; i < rowCount; i++) {
    const l = leftLines[i];
    if (l) doc.font("Helvetica").fontSize(9).fillColor(DARK).text(l, leftX, y, { width: colW, height: 13, ellipsis: true });
    const r = rightLines[i];
    if (r) doc.font("Helvetica").fontSize(9).fillColor(DARK).text(r, rightX, y, { width: colW, height: 13, ellipsis: true });
    y += 13;
  }
  if (y === startY) y += 13;
  y += 6;
  drawRule(doc, y);
  return y + 12;
}

function drawOrderReference(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, y: number): number {
  const ref = snapshot.orderReference;
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(BLUE)
    .text("END CUSTOMER & ORDER REFERENCE", MARGIN, y);
  y += 16;
  const rows: Array<[string, string]> = [
    ["End Customer Name", ref.endCustomerName],
    ["End Customer GSTIN", ref.endCustomerGstin || "N/A"],
    ["Customer PO Ref", ref.customerPoRef],
    ["Service / Platform", ref.servicePlatform || "N/A"],
    ["Tenant / Account ID", ref.tenantAccountId || "N/A"],
    ["Order Action", ref.orderAction || "N/A"],
    ["Domain", ref.domain || "N/A"],
  ];
  for (const [label, value] of rows) {
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text(`${label}:`, MARGIN, y, { width: 140 });
    doc.font("Helvetica").fontSize(9).fillColor(DARK).text(value, MARGIN + 140, y, { width: 360 });
    y += 13.5;
  }
  return y + 10;
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc.rect(MARGIN, y, CONTENT_WIDTH, 22).fill(LIGHT);
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(DARK);
  doc.text("#", COLS.num.x + 3, y + 6, { width: COLS.num.w - 4 });
  doc.text("Item / Description", COLS.description.x + 2, y + 6, { width: COLS.description.w - 4 });
  doc.text("SKU", COLS.sku.x + 2, y + 6, { width: COLS.sku.w - 4 });
  doc.text("Qty", COLS.qty.x + 2, y + 6, { width: COLS.qty.w - 4, align: "right" });
  doc.text("Unit", COLS.unit.x + 2, y + 6, { width: COLS.unit.w - 4 });
  doc.text("Rate", COLS.rate.x + 2, y + 6, { width: COLS.rate.w - 4, align: "right" });
  doc.text("Tax%", COLS.tax.x + 2, y + 6, { width: COLS.tax.w - 4, align: "right" });
  doc.text("Amount", COLS.amount.x + 2, y + 6, { width: COLS.amount.w - 4, align: "right" });
  drawRule(doc, y + 22);
  return y + 26;
}

function drawItems(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, startY: number): number {
  let y = startY;
  y = drawTableHeader(doc, y);

  for (const item of snapshot.items) {
    const descHeight = doc.font("Helvetica").fontSize(8.5).heightOfString(item.description, {
      width: COLS.description.w - 6,
    });
    const skuHeight = doc.font("Helvetica").fontSize(8.5).heightOfString(item.sku ?? "", {
      width: COLS.sku.w - 6,
    });
    const rowHeight = Math.max(30, Math.ceil(Math.max(descHeight, skuHeight)) + 20);

    if (y + rowHeight > PAGE_HEIGHT - 130) {
      doc.addPage();
      y = drawTableHeader(doc, MARGIN);
    }

    const baseline = y + 4;
    doc.font("Helvetica").fontSize(8.5).fillColor(DARK);
    doc.text(String(item.lineNo), COLS.num.x + 3, baseline, { width: COLS.num.w - 4 });
    doc.text(item.description, COLS.description.x + 2, baseline, { width: COLS.description.w - 6 });
    doc.text(item.sku ?? "", COLS.sku.x + 2, baseline, { width: COLS.sku.w - 4 });
    doc.text(String(item.quantity), COLS.qty.x + 2, baseline, { width: COLS.qty.w - 4, align: "right" });
    doc.text(item.unit, COLS.unit.x + 2, baseline, { width: COLS.unit.w - 4 });
    doc.text(formatINR(item.unitRate), COLS.rate.x + 2, baseline, { width: COLS.rate.w - 4, align: "right" });
    doc.text(formatTaxRate(item.taxRate), COLS.tax.x + 2, baseline, { width: COLS.tax.w - 4, align: "right" });
    doc.font("Helvetica-Bold").text(formatINR(item.amount), COLS.amount.x + 2, baseline, {
      width: COLS.amount.w - 4, align: "right",
    });

    const termParts: string[] = [];
    if (item.subscriptionStartDate && item.subscriptionEndDate) {
      termParts.push(`${item.subscriptionStartDate} to ${item.subscriptionEndDate}`);
    } else if (item.subscriptionTerm) {
      termParts.push(item.subscriptionTerm);
    }
    if (termParts.length) doc.font("Helvetica").fontSize(8).fillColor(MUTED)
      .text(`Term: ${termParts.join(" | ")}`, COLS.description.x + 2, baseline + rowHeight - 16, {
        width: CONTENT_WIDTH - COLS.description.w,
      });

    y += rowHeight;
    drawRule(doc, y, "#E2E8F0");
    y += 4;
  }
  return y + 8;
}

function drawTotalsAndFooter(doc: PDFKit.PDFDocument, snapshot: PoPdfSnapshot, y: number, draft: boolean): void {
  const labelX = MARGIN + 300;
  const valueX = MARGIN + 380;
  const valueW = CONTENT_WIDTH - 380;

  const { discountType, discountValue, discountAmount } = snapshot.financial;
  const discounted = snapshot.poType === "VENDOR" && (discountType === "FIXED" || discountType === "PERCENTAGE")
    && discountAmount && discountAmount !== "0.00";

  const bottom = doc.page.height - MARGIN;
  const footerStyle = { width: CONTENT_WIDTH, align: "center" as const, lineGap: 1 };
  let footer = draft ? "" : snapshot.company.pdfFooterText?.trim().replace(/\r\n?/g, "\n") ?? "";
  doc.font("Helvetica").fontSize(9.5);
  // If excessive manual line breaks exceed a whole page, reflow the text.
  if (footer && doc.heightOfString(footer, footerStyle) > bottom - MARGIN - 12) {
    footer = footer.replace(/\s*\n\s*/g, " ");
  }
  const footerY = bottom - 10 - (footer ? doc.heightOfString(footer, footerStyle) : 0);
  const wordsHeight = doc.heightOfString(snapshot.financial.amountInWords, { width: CONTENT_WIDTH - 100 });
  const notesHeight = snapshot.notes
    ? 12 + doc.fontSize(8.5).heightOfString(snapshot.notes, { width: CONTENT_WIDTH })
    : 0;
  const totalsHeight = (discounted ? 78 : 62) + Math.max(26, wordsHeight + 8);
  // Keep the totals with the declaration when they fit together on a fresh page.
  const required = totalsHeight + notesHeight + 16;
  if (y + totalsHeight > bottom || (y + required > footerY && MARGIN + required <= footerY)) {
    doc.addPage();
    y = MARGIN;
  }

  if (discounted) {
    const label = discountType === "PERCENTAGE" ? "Discount (" + discountValue + "%):" : "Discount:";
    doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(label, labelX - 55, y, { width: 133, align: "right" });
    const amount = formatINR(discountAmount);
    doc.font("Helvetica-Bold").fillColor(DARK).text(amount, valueX, y, { width: valueW, align: "right" });
    // Standard PDF Helvetica lacks the rupee glyph. Draw the minus and ₹ beside the aligned amount.
    const x = valueX + valueW - doc.widthOfString(amount) - 7;
    doc.save().translate(x, y + 0.5).strokeColor(DARK).lineWidth(0.85)
      .moveTo(-6, 3.7).lineTo(-2, 3.7)
      .moveTo(0, 0).lineTo(5.2, 0).moveTo(0, 1.6).lineTo(5.2, 1.6)
      .moveTo(1, 0).bezierCurveTo(5.2, 0, 5.2, 3.6, 0.7, 3.6).lineTo(4.5, 7.1)
      .stroke().restore();
    y += 16;
  }

  doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text("Subtotal:", labelX, y, { width: 78, align: "right" });
  doc.font("Helvetica-Bold").fillColor(DARK).text(formatINR(snapshot.financial.subtotal), valueX, y, { width: valueW, align: "right" });
  y += 16;

  doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(`${taxLabel(snapshot)}:`, labelX - 55, y, { width: 133, align: "right" });
  doc.font("Helvetica-Bold").fillColor(DARK).text(formatINR(snapshot.financial.gstAmount), valueX, y, { width: valueW, align: "right" });
  y += 10;
  drawRule(doc, y, "#94A3B8");
  y += 8;

  doc.font("Helvetica-Bold").fontSize(10).fillColor(DARK).text("GRAND TOTAL:", labelX, y, { width: 78, align: "right" });
  doc.font("Helvetica-Bold").fontSize(10).fillColor(BLUE).text(formatINR(snapshot.financial.grandTotal), valueX, y, { width: valueW, align: "right" });
  y += 10;
  drawRule(doc, y);
  y += 18;

  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(DARK).text("Amount in Words:", MARGIN, y, { width: 100 });
  doc.font("Helvetica").fontSize(9.5).fillColor(DARK).text(
    snapshot.financial.amountInWords, MARGIN + 100, y, { width: CONTENT_WIDTH - 100 },
  );
  y += Math.max(26, wordsHeight + 8);

  if (snapshot.notes) {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUTED).text("Notes:", MARGIN, y);
    doc.font("Helvetica").fontSize(8.5).text(snapshot.notes, MARGIN, y + 12, { width: CONTENT_WIDTH });
    // PDFKit flows long notes across pages. Its cursor is on the last page.
    y = doc.y;
  }

  if (footer) {
    if (y + 16 > footerY) doc.addPage();
    doc.font("Helvetica").fontSize(9.5).fillColor(MUTED).text(footer, MARGIN, footerY, footerStyle);
  }
  drawRule(doc, bottom, LINE);
}

function drawDraftWatermark(doc: PDFKit.PDFDocument, label: string): void {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.save();
    doc.rotate(-35, { origin: [PAGE_WIDTH / 2, PAGE_HEIGHT / 2] });
    doc.font("Helvetica-Bold").fontSize(56).fillColor("#E2E8F0")
      .text(label, 20, PAGE_HEIGHT / 2 - 40, { width: PAGE_WIDTH - 40, align: "center" });
    doc.restore();
  }
}

/** Server-side A4 PDF generation from an immutable PO snapshot. */
export async function renderPoPdf(snapshot: PoPdfSnapshot, options?: {
  isDraftPreview?: boolean;
  logoBuffer?: Buffer | null;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: MARGIN,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `Purchase Order ${snapshot.poNumber}${snapshot.approval.revisionLabel ? ` ${snapshot.approval.revisionLabel}` : ""}`,
        Author: snapshot.company.name,
        Subject: snapshot.poType === "VENDOR" ? "Nexelt Vendor Purchase Order" : "Internal Placeholder PO Reference",
        Creator: "Nexelt PO System",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    try {
      let y = MARGIN;
      if (options?.logoBuffer) {
        try {
          doc.image(options.logoBuffer, MARGIN, y, { fit: [110, 36] });
        } catch {
          // Invalid logo data never blocks issuance.
        }
      }
      y = drawHeader(doc, snapshot, y);
      y = drawInfoBlock(doc, snapshot, y);
      y = drawParties(doc, snapshot, y);
      if (snapshot.poType === "VENDOR") {
        y = drawOrderReference(doc, snapshot, y);
      }
      y = drawItems(doc, snapshot, y);
      const draft = !!options?.isDraftPreview || !snapshot.approval.approved;
      drawTotalsAndFooter(doc, snapshot, y, draft);

      if (draft) {
        drawDraftWatermark(doc, "DRAFT - NOT APPROVED");
      }
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}
