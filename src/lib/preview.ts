import type { Company, Customer, PurchaseOrder, PurchaseOrderDraftItem, Vendor, CustomerPOReference } from "@/generated/prisma/client";
import { calculateOrder, type TaxTreatment } from "@/lib/finance";
import { formatPoDate } from "@/lib/utils";
import type { CompanySnapshot, PoPdfSnapshot } from "@/lib/po-types";

export function companyToSnapshotDraft(company: Company): CompanySnapshot {
  const lines = Array.isArray(company.addressLines)
    ? company.addressLines.map(String).filter(Boolean)
    : [];
  return {
    name: company.name, addressLines: lines, city: company.city, state: company.state,
    pinCode: company.pinCode, country: company.country, phone: company.phone,
    gstin: company.gstin, logoStorageKey: company.logoStorageKey,
  };
}

export function draftToPreviewSnapshot(
  po: PurchaseOrder & {
    customer: Customer;
    vendor: Vendor | null;
    customerPoRef: CustomerPOReference | null;
    draftItems: PurchaseOrderDraftItem[];
  },
  company: CompanySnapshot,
): PoPdfSnapshot {
  const treatment = (po.taxTreatment ?? "GST") as TaxTreatment;
  const { lines: computedLines, totals } = calculateOrder(
    po.draftItems.map((i) => ({
      quantity: i.quantity.toString(), unitRate: i.unitRate.toString(), taxRate: i.taxRate.toString(),
      taxTreatment: treatment,
    })),
    po.poType === "VENDOR" ? { discountType: po.discountType, discountValue: po.discountValue.toString() } : undefined,
  );
  const items = po.draftItems.map((item, index) => {
    const c = computedLines[index]!;
    return {
      lineNo: item.lineNo, description: item.description, sku: item.sku,
      quantity: item.quantity.toString(), unit: item.unit,
      unitRate: item.unitRate.toString(), taxRate: item.taxRate.toString(),
      amount: c.amount, taxableAmount: c.taxableAmount, taxTreatment: c.taxTreatment,
      cgstAmount: c.cgstAmount, sgstAmount: c.sgstAmount, igstAmount: c.igstAmount,
      totalTaxAmount: c.totalTaxAmount, lineTotal: c.lineTotal,
      subscriptionStartDate: item.subscriptionStartDate ? formatPoDate(item.subscriptionStartDate) : null,
      subscriptionEndDate: item.subscriptionEndDate ? formatPoDate(item.subscriptionEndDate) : null,
      subscriptionTerm: item.subscriptionTerm, autoRenew: item.autoRenew,
    };
  });
  const refNumber = po.customerPoRef?.placeholderPoNumber
    ?? po.customerPoRef?.originalPoNumber
    ?? `DRAFT-${po.customerPoRef?.sourceCode ?? "REF"}`;

  return {
    poType: po.poType,
    poNumber: po.basePoNumber ?? `DRAFT-${po.customerPoRef?.sourceCode ?? "PO"}-[UNASSIGNED]`,
    poDate: po.poDate ? formatPoDate(po.poDate) : formatPoDate(new Date()),
    deliveryDue: po.deliveryDue ? formatPoDate(po.deliveryDue) : formatPoDate(new Date()),
    paymentTerms: po.paymentTerms ?? "Net 30",
    currency: po.currency,
    company,
    vendor: po.vendor ? {
      name: po.vendor.name, addressLines: [po.vendor.addressLine1, po.vendor.addressLine2, po.vendor.addressLine3].filter((x): x is string => Boolean(x)),
      city: po.vendor.city, state: po.vendor.state, stateCode: po.vendor.stateCode,
      pinCode: po.vendor.pinCode, country: po.vendor.country, phone: po.vendor.phone,
      email: po.vendor.email, gstin: po.vendor.gstin,
    } : null,
    customer: {
      name: po.customer.name, addressLines: [po.customer.addressLine1, po.customer.addressLine2].filter((x): x is string => Boolean(x)),
      city: po.customer.city, state: po.customer.state, stateCode: po.customer.stateCode,
      pinCode: po.customer.pinCode, country: po.customer.country, phone: po.customer.phone,
      billingEmail: po.customer.billingEmail, apEmail: po.customer.apEmail, gstin: po.customer.gstin,
    },
    orderReference: {
      endCustomerName: po.customer.name, endCustomerGstin: po.customer.gstin,
      customerPoRef: refNumber, servicePlatform: po.servicePlatform,
      tenantAccountId: po.tenantAccountId, orderAction: po.orderAction, domain: po.domain,
      sourceCode: po.sourceCode, sourceReference: po.sourceReference,
      isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
      customerBillingEmail: po.customer.billingEmail ?? po.customer.apEmail,
    },
    items,
    financial: {
      ...(po.poType === "VENDOR" && { originalSubtotal: totals.originalSubtotal, discountType: totals.discountType, discountValue: totals.discountValue, discountAmount: totals.discountAmount }),
      subtotal: totals.subtotal, gstAmount: totals.gstAmount, grandTotal: totals.grandTotal,
      cgstAmount: totals.cgstAmount, sgstAmount: totals.sgstAmount, igstAmount: totals.igstAmount,
      amountInWords: totals.amountInWords,
    },
    approval: {
      approved: false, revisionLabel: "Draft",
      templateVersion: po.poType === "VENDOR" ? "VENDOR-PO-1.0" : "INTERNAL-PO-1.0",
      poType: po.poType, isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
    },
    notes: po.notes,
  };
}

export type PreviewPoInput = Parameters<typeof draftToPreviewSnapshot>[0];
