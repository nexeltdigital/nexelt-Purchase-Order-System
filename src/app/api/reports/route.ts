import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError } from "@/lib/api";
import { toCsv, toXlsx, normalizeReportRow, REPORT_COLUMNS, generateGstSummary, type ReportRow } from "@/lib/export";
import { formatPoDate } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    const ctx = await requirePermission(PERMISSIONS.VIEW);
    const sp = new URL(request.url).searchParams;
    const type = sp.get("type") ?? "vendor";
    const format = sp.get("format") ?? "csv";
    if (format === "xlsx" && !ctx.permissions.has(PERMISSIONS.EXPORT_REPORTS)) {
      return NextResponse.json({ error: "Excel export not permitted" }, { status: 403 });
    }

    const where: Prisma.PurchaseOrderWhereInput = { softDeletedAt: null };
    if (type === "vendor" || type === "customer" || type === "monthly" || type === "yearly" || type === "gst") {
      where.poType = "VENDOR";
    } else if (type === "internal") {
      where.poType = "INTERNAL_PLACEHOLDER";
    } else if (type === "cancelled") {
      where.status = "CANCELLED";
    }
    if(!["monthly","yearly","vendor","customer","internal","gst","cancelled","revisions"].includes(type)||!["csv","xlsx"].includes(format))return NextResponse.json({error:"Invalid report or format"},{status:400});
    if(type==="revisions")where.currentRevisionNo={gt:1};
    const now=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const start=type==="monthly"?now.slice(0,7)+"-01":type==="yearly"?now.slice(0,4)+"-01-01":null;
    const from = sp.get("from")??start;
    const to = sp.get("to")??(start?now:null);
    if (from || to) {
      where.poDate = { ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}), ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}) };
    }
    if (sp.get("vendorId")) where.vendorId = sp.get("vendorId")!;
    if (sp.get("customerId")) where.customerId = sp.get("customerId")!;

    const orders = await prisma.purchaseOrder.findMany({
      where, orderBy: type==="customer"?[{customer:{name:"asc"}},{poDate:"desc"}]:{ poDate: "desc" },
      include: {
        customer: { select: { name: true } }, vendor: { select: { name: true } },
        customerPoRef: { select: { originalPoNumber: true, placeholderPoNumber: true } },
        revisions: { orderBy: { revisionNo: "desc" }, take: 1, include: { items: { orderBy: { lineNo: "asc" } } } },
      },
    });

    const rows: ReportRow[] = [];
    for (const o of orders) {
      if (type === "revisions" && o.currentRevisionNo < 2) continue;
      const rev = o.revisions[0];
      const term = rev?.items.map((i) => [i.subscriptionStartDate ? formatPoDate(i.subscriptionStartDate) : null, i.subscriptionEndDate ? formatPoDate(i.subscriptionEndDate) : null].filter(Boolean).join(" to ")).filter(Boolean).join("; ") ?? "";
      rows.push({
        poNumber: o.basePoNumber ?? "DRAFT/UNASSIGNED",
        poType: o.poType,
        status: o.status,
        poDate: o.poDate ? formatPoDate(o.poDate) : "",
        customer: o.customer.name,
        vendor: o.vendor?.name ?? o.customer.name,
        customerPoRef: o.customerPoRef?.placeholderPoNumber ?? o.customerPoRef?.originalPoNumber ?? "",
        servicePlatform: o.servicePlatform ?? "",
        subtotal: o.subtotal.toString(),
        gstAmount: o.gstAmount.toString(),
        grandTotal: o.grandTotal.toString(),
        revisionLabel: rev?.revisionLabel ?? "Draft",
        subscriptionTerm: term,
      });
    }

    let columns = REPORT_COLUMNS;
    let outputRows: Array<Record<string, unknown>> = rows.map(normalizeReportRow);
    if (type === "gst") {
      const summary = generateGstSummary(rows);
      columns = summary.columns;
      outputRows = summary.rows;
    }

    const filename = `nexelt-${type}-report`;
    if (format === "xlsx") {
      const buffer = await toXlsx(type, outputRows, columns);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return new NextResponse(toCsv(outputRows, columns), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
