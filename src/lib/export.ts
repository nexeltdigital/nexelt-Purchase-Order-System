import ExcelJS from "exceljs";
import { formatINR, formatTaxRate } from "@/lib/finance";

/** Prevent spreadsheet formula injection from customer/vendor-controlled text. */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function toCsv(rows: Array<Record<string, unknown>>, columns: string[]): string {
  const escape = (v: unknown) => {
    const s = sanitizeSpreadsheetCell(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(","), ...rows.map((r) => columns.map((c) => escape(r[c])).join(","))].join("\r\n");
}

export async function toXlsx(
  sheetName: string,
  rows: Array<Record<string, unknown>>,
  columns: string[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Nexelt PO System";
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31));
  sheet.columns = columns.map((c) => ({ header: c, key: c, width: Math.max(14, c.length + 4) }));
  for (const row of rows) {
    const safe: Record<string, string> = {};
    for (const c of columns) safe[c] = sanitizeSpreadsheetCell(row[c]);
    sheet.addRow(safe);
  }
  sheet.getRow(1).font = { bold: true, color: { argb: "FF1D4ED8" } };
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export interface ReportRow {
  poNumber: string;
  poType: string;
  status: string;
  poDate: string;
  customer: string;
  vendor: string;
  customerPoRef: string;
  servicePlatform: string;
  subtotal: string;
  gstAmount: string;
  grandTotal: string;
  revisionLabel: string;
  subscriptionTerm: string;
}

export function normalizeReportRow(row: ReportRow): Record<string, unknown> {
  return {
    "PO Number": row.poNumber,
    "PO Type": row.poType,
    Status: row.status,
    "PO Date": row.poDate,
    Customer: row.customer,
    Vendor: row.vendor,
    "Customer PO Ref": row.customerPoRef,
    "Service / Platform": row.servicePlatform,
    Subtotal: formatINR(row.subtotal),
    "GST Amount": formatINR(row.gstAmount),
    "Grand Total": formatINR(row.grandTotal),
    Revision: row.revisionLabel,
    "Subscription Term": row.subscriptionTerm,
  };
}

export const REPORT_COLUMNS = [
  "PO Number", "PO Type", "Status", "PO Date", "Customer", "Vendor",
  "Customer PO Ref", "Service / Platform", "Subtotal", "GST Amount",
  "Grand Total", "Revision", "Subscription Term",
];

export function generateGstSummary(rows: ReportRow[]): {
  columns: string[];
  rows: Array<Record<string, unknown>>;
} {
  const columns = ["GST Rate", "Taxable Value", "GST Amount", "CGST", "SGST", "IGST", "Invoice Count"];
  const byRate = new Map<string, { taxable: number; gst: number; count: number }>();
  for (const row of rows) {
    const rate = formatTaxRate("18.00");
    const acc = byRate.get(rate) ?? { taxable: 0, gst: 0, count: 0 };
    acc.taxable += Number(row.subtotal);
    acc.gst += Number(row.gstAmount);
    acc.count += 1;
    byRate.set(rate, acc);
  }
  return {
    columns,
    rows: [...byRate.entries()].map(([rate, acc]) => ({
      "GST Rate": rate,
      "Taxable Value": formatINR(acc.taxable.toFixed(2)),
      "GST Amount": formatINR(acc.gst.toFixed(2)),
      CGST: formatINR("0.00"),
      SGST: formatINR("0.00"),
      IGST: formatINR(acc.gst.toFixed(2)),
      "Invoice Count": acc.count,
    })),
  };
}
