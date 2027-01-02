import { Prisma } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/lib/prisma";
import { calculateOrder, determineTaxTreatment, type TaxTreatment, type LineFinancialResult, type TotalsResult } from "@/lib/finance";
import { formatPoNumber, allocatePoNumber } from "@/lib/numbering";
import { formatPoDate, parseBusinessDate, toDateInput } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import { AuthorizationError, PERMISSIONS, type AuthContext, type PermissionCode } from "@/lib/rbac-core";

function requirePermission(ctx: AuthContext, permission: PermissionCode): void {
  if (!ctx.permissions.has(permission)) throw new AuthorizationError(403, "Forbidden");
}
import { poInputSchema, type PoInput } from "@/lib/validation";
import type {
  CompanySnapshot,
  FinancialSnapshot,
  OrderReferenceSnapshot,
  PartySnapshot,
  PoLineSnapshot,
  PoPdfSnapshot,
  ApprovalSnapshot,
} from "@/lib/po-types";

export class PoWorkflowError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "PoWorkflowError";
  }
}

function companyToSnapshot(company: {
  name: string; addressLines: Prisma.JsonValue; city: string; state: string;
  pdfFooterText: string;
  pinCode: string; country: string; phone: string; gstin: string; logoStorageKey?: string | null;
}): CompanySnapshot {
  const lines = Array.isArray(company.addressLines)
    ? company.addressLines.map((x) => String(x)).filter(Boolean)
    : [];
  return {
    name: company.name, addressLines: lines, city: company.city, state: company.state,
    pinCode: company.pinCode, country: company.country, phone: company.phone,
    gstin: company.gstin, logoStorageKey: company.logoStorageKey ?? null,
    pdfFooterText: company.pdfFooterText,
  };
}

function partyToSnapshot(party: {
  name: string; legalName?: string | null; addressLine1: string; addressLine2?: string | null;
  addressLine3?: string | null; city: string; state: string; stateCode?: string | null;
  pinCode?: string | null; country?: string | null; phone?: string | null; email?: string | null;
  gstin?: string | null; billingEmail?: string | null; apEmail?: string | null;
}): PartySnapshot {
  return {
    name: party.name,
    legalName: party.legalName ?? null,
    addressLines: [party.addressLine1, party.addressLine2, party.addressLine3].filter((x): x is string => Boolean(x)),
    city: party.city,
    state: party.state,
    stateCode: party.stateCode ?? null,
    pinCode: party.pinCode ?? null,
    country: party.country ?? "India",
    phone: party.phone ?? null,
    email: party.email ?? null,
    gstin: party.gstin ?? null,
    billingEmail: party.billingEmail ?? null,
    apEmail: party.apEmail ?? null,
  };
}

export function computeLineSnapshots(
  input: Pick<PoInput, "items">,
  treatment: TaxTreatment,
): { lines: PoLineSnapshot[]; totals: TotalsResult; computedLines: LineFinancialResult[] } {
  const { lines: computedLines, totals } = calculateOrder(
    input.items.map((item) => ({
      quantity: item.quantity,
      unitRate: item.unitRate,
      taxRate: item.taxRate,
      taxTreatment: treatment,
    })),
  );
  const lines: PoLineSnapshot[] = input.items.map((item, index) => {
    const c = computedLines[index]!;
    return {
      lineNo: item.lineNo || index + 1,
      description: item.description,
      sku: item.sku ?? null,
      quantity: item.quantity,
      unit: item.unit,
      unitRate: item.unitRate,
      taxRate: item.taxRate,
      amount: c.amount,
      taxTreatment: c.taxTreatment,
      cgstAmount: c.cgstAmount,
      sgstAmount: c.sgstAmount,
      igstAmount: c.igstAmount,
      totalTaxAmount: c.totalTaxAmount,
      lineTotal: c.lineTotal,
      subscriptionStartDate: item.subscriptionStartDate ? formatPoDate(parseBusinessDate(item.subscriptionStartDate)!) : null,
      subscriptionEndDate: item.subscriptionEndDate ? formatPoDate(parseBusinessDate(item.subscriptionEndDate)!) : null,
      subscriptionTerm: item.subscriptionTerm ?? null,
      autoRenew: item.autoRenew,
    };
  });
  return { lines, totals, computedLines };
}

function financialSnapshot(totals: TotalsResult): FinancialSnapshot {
  return {
    subtotal: totals.subtotal, gstAmount: totals.gstAmount, grandTotal: totals.grandTotal,
    cgstAmount: totals.cgstAmount, sgstAmount: totals.sgstAmount, igstAmount: totals.igstAmount,
    amountInWords: totals.amountInWords,
  };
}

export async function createDraftPo(ctx: AuthContext, rawInput: unknown) {
  requirePermission(ctx, PERMISSIONS.CREATE_PO);
  const input = poInputSchema.parse(rawInput);

  const [company, customer, vendor, settings] = await Promise.all([
    prisma.company.findFirst({ orderBy: { updatedAt: "desc" } }),
    prisma.customer.findUnique({ where: { id: input.customerId } }),
    input.vendorId ? prisma.vendor.findUnique({ where: { id: input.vendorId } }) : Promise.resolve(null),
    prisma.systemSetting.findMany(),
  ]);
  if (!company) throw new PoWorkflowError(500, "Company master is not configured");
  if (!customer?.isActive) throw new PoWorkflowError(409, "Select an active customer");
  if(input.poType==="VENDOR"&&!vendor?.isActive) throw new PoWorkflowError(409,"Select an active vendor");


  const explicitTreatment = input.taxTreatment
    ? input.taxTreatment as TaxTreatment
    : null;
  const treatment = determineTaxTreatment({
    supplierStateCode: vendor?.stateCode,
    placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? customer.stateCode,
    taxRate: input.items[0]?.taxRate ?? "18.00",
    explicitTreatment,
  });
  const { totals, computedLines } = computeLineSnapshots(input, treatment);

  const po = await prisma.$transaction(async (tx) => {
    const ref = await tx.customerPOReference.create({
      data: {
        kind: input.customerPoAvailability === "ORIGINAL" ? "ORIGINAL" : "PLACEHOLDER",
        customerId: customer.id,
        originalPoNumber: input.customerPoAvailability === "ORIGINAL" ? input.originalPoNumber : null,
        originalPoDate: input.customerPoAvailability === "ORIGINAL" && input.originalPoDate
          ? parseBusinessDate(input.originalPoDate) : null,
        placeholderPoNumber: null, // allocated at issuance only
        sourceCode: input.customerPoAvailability === "PLACEHOLDER" ? input.placeholderSource : null,
        sourceReference: input.sourceReference ?? null,
        createdById: ctx.id,
      },
    });

    const created = await tx.purchaseOrder.create({
      data: {
        poType: input.poType,
        status: "DRAFT",
        customerId: customer.id,
        vendorId: vendor?.id ?? null,
        customerPoReferenceId: ref.id,
        sourceCode: input.placeholderSource ?? null,
        sourceReference: input.sourceReference ?? null,
        poDate: parseBusinessDate(input.poDate),
        deliveryDue: parseBusinessDate(input.deliveryDue),
        paymentTerms: input.paymentTerms,
        currency: input.currency,
        servicePlatform: input.servicePlatform ?? null,
        tenantAccountId: input.tenantAccountId ?? null,
        orderAction: input.orderAction ?? null,
        domain: input.domain ?? null,
        taxTreatment: treatment,
        placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? customer.stateCode ?? null,
        subtotal: totals.subtotal,
        gstAmount: totals.gstAmount,
        grandTotal: totals.grandTotal,
        amountInWords: totals.amountInWords,
        notes: input.notes ?? null,
        createdById: ctx.id,
        draftItems: {
          create: input.items.map((item, index) => ({
            lineNo: item.lineNo || index + 1,
            description: item.description,
            sku: item.sku ?? null,
            quantity: item.quantity,
            unit: item.unit,
            unitRate: item.unitRate,
            taxRate: item.taxRate,
            amount: computedLines[index]!.amount,
            subscriptionStartDate: parseBusinessDate(item.subscriptionStartDate),
            subscriptionEndDate: parseBusinessDate(item.subscriptionEndDate),
            subscriptionTerm: item.subscriptionTerm ?? null,
            autoRenew: item.autoRenew,
          })),
        },
      },
    });
    await tx.purchaseOrderApproval.create({
      data: { poId: created.id, action: "SUBMIT", actorId: ctx.id, comment: "Draft created" },
    });
    return created;
  });

  void settings;
  await logAudit({ actorId: ctx.id, action: "PO_DRAFT_CREATED", entityType: "PurchaseOrder", entityId: po.id, newValues: { poType: input.poType, customerId: customer.id, vendorId: vendor?.id, grandTotal: totals.grandTotal } });
  return po;
}

type EditablePo = Prisma.PurchaseOrderGetPayload<{ include: { draftItems: true } }>;

function editableAuditValues(po: Omit<EditablePo, "draftItems"> & { draftItems?: EditablePo["draftItems"] }) {
  return {
    status: po.status,
    poType: po.poType,
    customerId: po.customerId,
    vendorId: po.vendorId,
    poDate: po.poDate?.toISOString() ?? null,
    deliveryDue: po.deliveryDue?.toISOString() ?? null,
    paymentTerms: po.paymentTerms,
    currency: po.currency,
    servicePlatform: po.servicePlatform,
    tenantAccountId: po.tenantAccountId,
    orderAction: po.orderAction,
    domain: po.domain,
    taxTreatment: po.taxTreatment,
    placeOfSupplyStateCode: po.placeOfSupplyStateCode,
    subtotal: po.subtotal.toString(),
    gstAmount: po.gstAmount.toString(),
    grandTotal: po.grandTotal.toString(),
    amountInWords: po.amountInWords,
    notes: po.notes,
    items: (po.draftItems ?? []).map((i) => ({
      lineNo: i.lineNo,
      description: i.description,
      sku: i.sku,
      quantity: i.quantity.toString(),
      unit: i.unit,
      unitRate: i.unitRate.toString(),
      taxRate: i.taxRate.toString(),
      amount: i.amount.toString(),
      subscriptionStartDate: i.subscriptionStartDate?.toISOString() ?? null,
      subscriptionEndDate: i.subscriptionEndDate?.toISOString() ?? null,
      subscriptionTerm: i.subscriptionTerm,
      autoRenew: i.autoRenew,
    })),
  };
}

/** Server-side decimal recalculation for editable (unissued) POs only. */
async function applyEditablePoUpdate(tx: Tx, existing: EditablePo, input: PoInput) {
  const [customer, vendor] = await Promise.all([
    tx.customer.findUnique({ where: { id: input.customerId } }),
    input.vendorId ? tx.vendor.findUnique({ where: { id: input.vendorId } }) : Promise.resolve(null),
  ]);
  if (!customer?.isActive) throw new PoWorkflowError(409, "Select an active customer");
  if (input.poType === "VENDOR" && !vendor?.isActive) throw new PoWorkflowError(409, "Select an active vendor");

  const treatment = determineTaxTreatment({
    supplierStateCode: vendor?.stateCode,
    placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? customer.stateCode,
    taxRate: input.items[0]?.taxRate ?? "18.00",
    explicitTreatment: (input.taxTreatment as TaxTreatment | null) ?? null,
  });
  const { totals, computedLines } = computeLineSnapshots(input, treatment);

  if (existing.customerPoReferenceId) {
    await tx.customerPOReference.update({
      where: { id: existing.customerPoReferenceId },
      data: {
        customerId: customer.id,
        kind: input.customerPoAvailability === "ORIGINAL" ? "ORIGINAL" : "PLACEHOLDER",
        originalPoNumber: input.customerPoAvailability === "ORIGINAL" ? input.originalPoNumber ?? null : null,
        originalPoDate: input.customerPoAvailability === "ORIGINAL" && input.originalPoDate
          ? parseBusinessDate(input.originalPoDate) : null,
        sourceCode: input.customerPoAvailability === "PLACEHOLDER" ? input.placeholderSource : null,
        sourceReference: input.sourceReference ?? null,
      },
    });
  }
  // Draft lines are working copies; issued revision snapshots are never touched.
  await tx.purchaseOrderDraftItem.deleteMany({ where: { purchaseOrderId: existing.id } });
  const updated = await tx.purchaseOrder.update({
    where: { id: existing.id, status: existing.status, softDeletedAt: null, updatedAt: existing.updatedAt },
    data: {
      poType: input.poType,
      customerId: customer.id,
      vendorId: vendor?.id ?? null,
      sourceCode: input.placeholderSource ?? null,
      sourceReference: input.sourceReference ?? null,
      poDate: parseBusinessDate(input.poDate),
      deliveryDue: parseBusinessDate(input.deliveryDue),
      paymentTerms: input.paymentTerms,
      currency: input.currency,
      servicePlatform: input.servicePlatform ?? null,
      tenantAccountId: input.tenantAccountId ?? null,
      orderAction: input.orderAction ?? null,
      domain: input.domain ?? null,
      taxTreatment: treatment,
      placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? customer.stateCode ?? null,
      subtotal: totals.subtotal,
      gstAmount: totals.gstAmount,
      grandTotal: totals.grandTotal,
      amountInWords: totals.amountInWords,
      notes: input.notes ?? null,
      draftItems: {
        create: input.items.map((item, index) => ({
          lineNo: item.lineNo || index + 1,
          description: item.description,
          sku: item.sku ?? null,
          quantity: item.quantity,
          unit: item.unit,
          unitRate: item.unitRate,
          taxRate: item.taxRate,
          amount: computedLines[index]!.amount,
          subscriptionStartDate: parseBusinessDate(item.subscriptionStartDate),
          subscriptionEndDate: parseBusinessDate(item.subscriptionEndDate),
          subscriptionTerm: item.subscriptionTerm ?? null,
          autoRenew: item.autoRenew,
        })),
      },
    },
  });
  return updated;
}

async function loadEditablePo(poId: string, allowedStatuses: readonly ("DRAFT" | "PENDING_APPROVAL" | "CHANGES_REQUESTED")[]): Promise<EditablePo> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id: poId }, include: { draftItems: true } });
  if (!existing || existing.softDeletedAt) throw new PoWorkflowError(404, "Purchase order not found");
  if (!allowedStatuses.includes(existing.status as never)) {
    throw new PoWorkflowError(409, "This purchase order cannot be edited in its current status; issued POs require a revision");
  }
  if (existing.basePoNumber) {
    throw new PoWorkflowError(409, "Issued purchase orders cannot be edited directly; create a revision instead");
  }
  return existing;
}

export async function updateDraftPo(ctx: AuthContext, poId: string, rawInput: unknown) {
  requirePermission(ctx, PERMISSIONS.EDIT_DRAFT);
  const input = poInputSchema.parse(rawInput);
  const existing = await loadEditablePo(poId, ["DRAFT"]);
  const updated = await prisma.$transaction((tx) => applyEditablePoUpdate(tx, existing, input));
  await logAudit({
    actorId: ctx.id, action: "PO_DRAFT_UPDATED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: editableAuditValues(existing),
    newValues: { ...editableAuditValues(updated), items: input.items.map((i) => ({ lineNo: i.lineNo, description: i.description, sku: i.sku, quantity: i.quantity, unitRate: i.unitRate, taxRate: i.taxRate })) },
  });
  return updated;
}

/** Master Admin edit of a pending approval PO. Status stays PENDING_APPROVAL; approval is still required. */
export async function updatePendingPo(ctx: AuthContext, poId: string, rawInput: unknown) {
  requirePermission(ctx, PERMISSIONS.APPROVE_PO);
  const input = poInputSchema.parse(rawInput);
  const existing = await loadEditablePo(poId, ["PENDING_APPROVAL"]);
  const updated = await prisma.$transaction(async (tx) => {
    const result = await applyEditablePoUpdate(tx, existing, input);
    await tx.purchaseOrderApproval.create({
      data: { poId, action: "ADMIN_EDIT", actorId: ctx.id, comment: "Master Admin corrected pending PO; approval still required" },
    });
    return result;
  });
  await logAudit({
    actorId: ctx.id, action: "PO_PENDING_ADMIN_EDITED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: editableAuditValues(existing),
    newValues: { ...editableAuditValues(updated), items: input.items.map((i) => ({ lineNo: i.lineNo, description: i.description, sku: i.sku, quantity: i.quantity, unitRate: i.unitRate, taxRate: i.taxRate })) },
  });
  return updated;
}

/** Original creator (or Master Admin) corrects a PO returned with CHANGES_REQUESTED. */
export async function updateChangesRequestedPo(ctx: AuthContext, poId: string, rawInput: unknown) {
  requirePermission(ctx, PERMISSIONS.VIEW);
  const input = poInputSchema.parse(rawInput);
  const existing = await loadEditablePo(poId, ["CHANGES_REQUESTED"]);
  if (existing.createdById !== ctx.id && !ctx.permissions.has(PERMISSIONS.APPROVE_PO)) {
    throw new AuthorizationError(403, "Only the original creator or a Master Admin may correct this purchase order");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await applyEditablePoUpdate(tx, existing, input);
    await tx.purchaseOrderApproval.create({
      data: { poId, action: "CREATOR_EDIT", actorId: ctx.id, comment: "Corrections saved; awaiting resubmission" },
    });
    return result;
  });
  await logAudit({
    actorId: ctx.id, action: "PO_CHANGES_CORRECTED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: editableAuditValues(existing),
    newValues: { ...editableAuditValues(updated), items: input.items.map((i) => ({ lineNo: i.lineNo, description: i.description, sku: i.sku, quantity: i.quantity, unitRate: i.unitRate, taxRate: i.taxRate })) },
  });
  return updated;
}

export async function requestChangesPo(ctx: AuthContext, poId: string, reason: string) {
  requirePermission(ctx, PERMISSIONS.APPROVE_PO);
  const trimmed = reason?.trim() ?? "";
  if (trimmed.length < 3 || trimmed.length > 500) throw new PoWorkflowError(400, "A correction reason (3-500 characters) is required");
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po || po.softDeletedAt) throw new PoWorkflowError(404, "Purchase order not found");
  if (po.status !== "PENDING_APPROVAL" || po.basePoNumber) {
    throw new PoWorkflowError(409, "Only unissued POs pending approval can be returned for changes");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.purchaseOrder.update({
      where: { id: poId, status: "PENDING_APPROVAL", softDeletedAt: null },
      data: { status: "CHANGES_REQUESTED" },
    });
    await tx.purchaseOrderApproval.create({
      data: { poId, action: "REQUEST_CHANGES", actorId: ctx.id, comment: trimmed },
    });
    return result;
  });
  await logAudit({
    actorId: ctx.id, action: "PO_CHANGES_REQUESTED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: { status: po.status }, newValues: { status: "CHANGES_REQUESTED", reason: trimmed },
  });
  return updated;
}

export async function rejectPo(ctx: AuthContext, poId: string, reason: string) {
  requirePermission(ctx, PERMISSIONS.APPROVE_PO);
  const trimmed = reason?.trim() ?? "";
  if (trimmed.length < 3 || trimmed.length > 500) throw new PoWorkflowError(400, "A rejection reason (3-500 characters) is required");
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po || po.softDeletedAt) throw new PoWorkflowError(404, "Purchase order not found");
  if (!["PENDING_APPROVAL", "CHANGES_REQUESTED"].includes(po.status) || po.basePoNumber) {
    throw new PoWorkflowError(409, "Only unissued POs awaiting approval or correction can be rejected");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.purchaseOrder.update({
      where: { id: poId, status: po.status, softDeletedAt: null },
      data: { status: "REJECTED" },
    });
    await tx.purchaseOrderApproval.create({
      data: { poId, action: "REJECT", actorId: ctx.id, comment: trimmed },
    });
    return result;
  });
  await logAudit({
    actorId: ctx.id, action: "PO_REJECTED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: { status: po.status }, newValues: { status: "REJECTED", reason: trimmed },
  });
  return updated;
}

export async function resubmitPo(ctx: AuthContext, poId: string) {
  requirePermission(ctx, PERMISSIONS.VIEW);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po || po.softDeletedAt) throw new PoWorkflowError(404, "Purchase order not found");
  if (po.status !== "CHANGES_REQUESTED") {
    throw new PoWorkflowError(409, "Only POs with requested changes can be resubmitted");
  }
  if (po.createdById !== ctx.id && !ctx.permissions.has(PERMISSIONS.APPROVE_PO)) {
    throw new AuthorizationError(403, "Only the original creator or a Master Admin may resubmit this purchase order");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.purchaseOrder.update({
      where: { id: poId, status: "CHANGES_REQUESTED", softDeletedAt: null },
      data: { status: "PENDING_APPROVAL", submittedAt: new Date() },
    });
    await tx.purchaseOrderApproval.create({
      data: { poId, action: "RESUBMIT", actorId: ctx.id, comment: "Resubmitted for approval" },
    });
    return result;
  });
  await logAudit({
    actorId: ctx.id, action: "PO_RESUBMITTED", entityType: "PurchaseOrder", entityId: poId,
    previousValues: { status: po.status }, newValues: { status: "PENDING_APPROVAL" },
  });
  return updated;
}

export async function submitPo(ctx: AuthContext, poId: string) {
  requirePermission(ctx, PERMISSIONS.SUBMIT_PO);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new PoWorkflowError(404, "Purchase order not found");
  if (po.status !== "DRAFT" || po.softDeletedAt) {
    throw new PoWorkflowError(409, "Only drafts may be submitted for approval");
  }
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.purchaseOrder.update({
      where: { id: poId,status:"DRAFT",softDeletedAt:null },
      data: { status: "PENDING_APPROVAL", submittedAt: new Date() },
    });
    await tx.purchaseOrderApproval.create({ data: { poId, action: "SUBMIT", actorId: ctx.id } });
    return result;
  });
  await logAudit({ actorId: ctx.id, action: "PO_SUBMITTED", entityType: "PurchaseOrder", entityId: poId });
  return updated;
}

async function buildSnapshotFromDraft(tx: Tx, poId: string, poNumber: string, revisionNo: number, revisionReason: string | null, ctx: AuthContext): Promise<{
  snapshot: PoPdfSnapshot;
  lines: PoLineSnapshot[];
  totals: TotalsResult;
  computedLines: LineFinancialResult[];
  poDate: Date;
  deliveryDue: Date;
}> {
  const po = await tx.purchaseOrder.findUniqueOrThrow({
    where: { id: poId },
    include: {
      customer: true,
      vendor: true,
      customerPoRef: true,
      draftItems: { orderBy: { lineNo: "asc" } },
    },
  });
  const company = await tx.company.findFirstOrThrow({ orderBy: { updatedAt: "desc" } });

  const treatment = (po.taxTreatment ?? "GST") as TaxTreatment;
  const { lines, totals, computedLines } = computeLineSnapshots(
    {
      items: po.draftItems.map((i) => ({
        lineNo: i.lineNo,
        description: i.description,
        sku: i.sku,
        quantity: i.quantity.toString(),
        unit: i.unit,
        unitRate: i.unitRate.toString(),
        taxRate: i.taxRate.toString(),
        subscriptionStartDate: i.subscriptionStartDate ? toDateInput(i.subscriptionStartDate) : null,
        subscriptionEndDate: i.subscriptionEndDate ? toDateInput(i.subscriptionEndDate) : null,
        subscriptionTerm: i.subscriptionTerm,
        autoRenew: i.autoRenew,
      })),
    },
    treatment,
  );

  const customerPoRefNumber = po.customerPoRef?.placeholderPoNumber
    ?? po.customerPoRef?.originalPoNumber
    ?? (po.customerPoRef?.sourceCode && po.customerPoRef.sourceReference
      ? `${po.customerPoRef.sourceCode}: ${po.customerPoRef.sourceReference}`
      : "PENDING REFERENCE");

  const orderReference: OrderReferenceSnapshot = {
    endCustomerName: po.customer.name,
    endCustomerGstin: po.customer.gstin,
    customerPoRef: customerPoRefNumber,
    servicePlatform: po.servicePlatform,
    tenantAccountId: po.tenantAccountId,
    orderAction: po.orderAction,
    domain: po.domain,
    sourceCode: po.sourceCode,
    sourceReference: po.sourceReference,
    isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
    customerBillingEmail: po.customer.billingEmail ?? po.customer.apEmail ?? null,
  };

  const revisionLabel = `Rev ${String(revisionNo).padStart(2, "0")}`;
  const approval: ApprovalSnapshot = {
    approved: true,
    approvedById: ctx.id,
    approvedByName: ctx.name,
    approvedAt: new Date().toISOString(),
    revisionLabel,
    templateVersion: po.poType === "VENDOR" ? company.vendorTemplateVersion : company.placeholderTemplateVersion,
    poType: po.poType,
    isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
  };

  const snapshot: PoPdfSnapshot = {
    poType: po.poType,
    poNumber,
    poDate: po.poDate ? formatPoDate(po.poDate) : formatPoDate(new Date()),
    deliveryDue: po.deliveryDue ? formatPoDate(po.deliveryDue) : formatPoDate(new Date()),
    paymentTerms: po.paymentTerms ?? company.defaultPaymentTerms,
    currency: po.currency,
    company: companyToSnapshot(company),
    vendor: po.vendor ? partyToSnapshot(po.vendor) : null,
    customer: partyToSnapshot(po.customer),
    orderReference,
    items: lines,
    financial: financialSnapshot(totals),
    approval,
    notes: po.notes,
  };
  return {
    snapshot,
    lines,
    totals,
    computedLines,
    poDate: po.poDate ?? new Date(),
    deliveryDue: po.deliveryDue ?? po.poDate ?? new Date(),
  };
}

// Snapshot dates use the printed DD-Mon-YYYY form. Persist the same calendar day.
function snapshotDate(value?:string|null){
 if(!value)return null;
 const [day,month,year]=value.split("-");
 const index=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].indexOf(month??"");
 return index<0?parseBusinessDate(value):parseBusinessDate(year+"-"+String(index+1).padStart(2,"0")+"-"+day)
}

async function persistRevision(
  tx: Tx,
  params: { poId: string; poNumber: string; revisionNo: number; revisionReason: string | null; createdById: string },
  data: Awaited<ReturnType<typeof buildSnapshotFromDraft>>,
  poType: "VENDOR" | "INTERNAL_PLACEHOLDER",
  templateVersion: string,
) {
  const revision = await tx.purchaseOrderRevision.create({
    data: {
      purchaseOrder: { connect: { id: params.poId } },
      revisionNo: params.revisionNo,
      revisionLabel: `Rev ${String(params.revisionNo).padStart(2, "0")}`,
      poNumber: params.poNumber,
      poType,
      poDate: data.poDate,
      deliveryDue: data.deliveryDue,
      paymentTerms: data.snapshot.paymentTerms,
      currency: data.snapshot.currency,
      companySnapshot: data.snapshot.company as unknown as Prisma.InputJsonValue,
      vendorSnapshot: data.snapshot.vendor ? (data.snapshot.vendor as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      customerSnapshot: data.snapshot.customer as unknown as Prisma.InputJsonValue,
      orderReferenceSnapshot: data.snapshot.orderReference as unknown as Prisma.InputJsonValue,
      lineItemSnapshot: data.snapshot.items as unknown as Prisma.InputJsonValue,
      financialSnapshot: data.snapshot.financial as unknown as Prisma.InputJsonValue,
      approvalSnapshot: data.snapshot.approval as unknown as Prisma.InputJsonValue,
      templateVersion,
      revisionReason: params.revisionReason,
      createdBy: { connect: { id: params.createdById } },
      items: {
        create: data.lines.map((l, index) => ({
          lineNo: l.lineNo,
          description: l.description,
          sku: l.sku,
          quantity: l.quantity,
          unit: l.unit,
          unitRate: l.unitRate,
          taxRate: l.taxRate,
          taxTreatment: l.taxTreatment,
          amount: data.computedLines[index]!.amount,
          taxableAmount: data.computedLines[index]!.taxableAmount,
          cgstAmount: l.cgstAmount,
          sgstAmount: l.sgstAmount,
          igstAmount: l.igstAmount,
          totalTaxAmount: l.totalTaxAmount,
          lineTotal: l.lineTotal,
          subscriptionStartDate: snapshotDate(l.subscriptionStartDate),
          subscriptionEndDate: snapshotDate(l.subscriptionEndDate),
          subscriptionTerm: l.subscriptionTerm,
          autoRenew: l.autoRenew,
        })),
      },
    },
  });
  await tx.documentGenerationJob.create({
    data: {
      po: { connect: { id: params.poId } },
      revision: { connect: { id: revision.id } },
      status: "PENDING",
      attempts: 0,
    },
  });
  return revision;
}

/**
 * Approve + issue PO(s) in a single DB transaction.
 * Allocates official numbers, persists immutable snapshots, records approvals.
 * PDF generation happens afterwards (idempotent retry; never re-issues).
 */
export async function approveAndIssuePo(ctx: AuthContext, poId: string) {
  requirePermission(ctx, PERMISSIONS.APPROVE_PO);

  const result = await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: poId },
      include: { customerPoRef: true, vendor: true },
    });
    if (po.status !== "PENDING_APPROVAL") {
      throw new PoWorkflowError(409, "Only POs pending approval can be issued");
    }
    if (po.basePoNumber) {
      throw new PoWorkflowError(409, "PO has already been issued; create a revision instead");
    }
    if (po.poType === "VENDOR" && !po.vendor) {
      throw new PoWorkflowError(409, "Vendor is required to issue a vendor PO");
    }

    const company = await tx.company.findFirstOrThrow({ orderBy: { updatedAt: "desc" } });
    const issuedRevisionIds: string[] = [];

    // Step 1: If a placeholder internal PO is required, allocate its independent
    // INT-[SRC]-[YY]-[NNNNN] number and issue its immutable snapshot first.
    let placeholderPoNumber: string | null = po.customerPoRef?.placeholderPoNumber ?? null;
    if (po.poType === "VENDOR" && po.customerPoRef?.kind === "PLACEHOLDER" && !placeholderPoNumber) {
      const src = po.customerPoRef.sourceCode;
      if (!src || !["EMAIL", "REN", "SO"].includes(src)) {
        throw new PoWorkflowError(409, "Placeholder source code (EMAIL/REN/SO) is required");
      }
      const placeholderPo = await tx.purchaseOrder.create({
        data: {
          poType: "INTERNAL_PLACEHOLDER",
          status: "PENDING_APPROVAL",
          customerId: po.customerId,
          customerPoReferenceId: po.customerPoRef.id,
          sourceCode: src,
          sourceReference: po.sourceReference,
          poDate: po.poDate,
          deliveryDue: po.deliveryDue ?? po.poDate,
          paymentTerms: po.paymentTerms,
          currency: po.currency,
          servicePlatform: po.servicePlatform,
          tenantAccountId: po.tenantAccountId,
          orderAction: po.orderAction,
          domain: po.domain,
          taxTreatment: po.taxTreatment,
          placeOfSupplyStateCode: po.placeOfSupplyStateCode,
          subtotal: po.subtotal,
          gstAmount: po.gstAmount,
          grandTotal: po.grandTotal,
          amountInWords: po.amountInWords,
          notes: po.notes,
          createdById: po.createdById,
        },
      });
      await tx.purchaseOrderDraftItem.createMany({
        data: (await tx.purchaseOrderDraftItem.findMany({ where: { purchaseOrderId: poId } })).map((i) => ({
          purchaseOrderId: placeholderPo.id,
          lineNo: i.lineNo,
          description: i.description,
          sku: i.sku,
          quantity: i.quantity.toString(),
          unit: i.unit,
          unitRate: i.unitRate.toString(),
          taxRate: i.taxRate.toString(),
          amount: i.amount.toString(),
          subscriptionStartDate: i.subscriptionStartDate,
          subscriptionEndDate: i.subscriptionEndDate,
          subscriptionTerm: i.subscriptionTerm,
          autoRenew: i.autoRenew,
        })),
      });
      const internalAlloc = await allocatePoNumber(tx, { family: "INTERNAL", code: src });
      placeholderPoNumber = internalAlloc.poNumber;
      await tx.customerPOReference.update({
        where: { id: po.customerPoRef.id },
        data: { placeholderPoNumber },
      });

      const phData = await buildSnapshotFromDraft(tx, placeholderPo.id, placeholderPoNumber, 1, null, ctx);
      const phRev = await persistRevision(
        tx, { poId: placeholderPo.id, poNumber: placeholderPoNumber, revisionNo: 1, revisionReason: null, createdById: ctx.id },
        phData, "INTERNAL_PLACEHOLDER", company.placeholderTemplateVersion,
      );
      await tx.purchaseOrder.update({
        where: { id: placeholderPo.id },
        data: { status: "APPROVED", basePoNumber: placeholderPoNumber, currentRevisionNo: 1, issuedAt: new Date(), subtotal: phData.totals.subtotal, gstAmount: phData.totals.gstAmount, grandTotal: phData.totals.grandTotal, amountInWords: phData.totals.amountInWords },
      });
      await tx.purchaseOrderApproval.createMany({
        data: [
          { poId: placeholderPo.id, revisionId: phRev.id, action: "APPROVE", actorId: ctx.id },
          { poId: placeholderPo.id, revisionId: phRev.id, action: "ISSUE", actorId: ctx.id, comment: placeholderPoNumber },
        ],
      });
      issuedRevisionIds.push(phRev.id);
    }

    // Step 2: Allocate the global VENDOR sequence and persist the vendor snapshot.
    const code = po.poType === "VENDOR" ? po.vendor!.vendorCode : (po.sourceCode ?? "INT");
    const family = po.poType === "VENDOR" ? "VENDOR" : "INTERNAL";
    const alloc = await allocatePoNumber(tx, { family, code });
    if(po.poType==="INTERNAL_PLACEHOLDER"&&po.customerPoRef?.kind==="PLACEHOLDER"&&!po.customerPoRef.placeholderPoNumber){await tx.customerPOReference.update({where:{id:po.customerPoRef.id},data:{placeholderPoNumber:alloc.poNumber}})}
    const data = await buildSnapshotFromDraft(tx, poId, alloc.poNumber, 1, null, ctx);
    const revision = await persistRevision(
      tx, { poId, poNumber: alloc.poNumber, revisionNo: 1, revisionReason: null, createdById: ctx.id },
      data, po.poType, po.poType === "VENDOR" ? company.vendorTemplateVersion : company.placeholderTemplateVersion,
    );
    await tx.purchaseOrder.update({
      where: { id: poId },
      data: {
        status: "APPROVED",
        basePoNumber: alloc.poNumber,
        currentRevisionNo: 1,
        issuedAt: new Date(),
        subtotal: data.totals.subtotal,
        gstAmount: data.totals.gstAmount,
        grandTotal: data.totals.grandTotal,
        amountInWords: data.totals.amountInWords,
      },
    });
    await tx.purchaseOrderApproval.createMany({
      data: [
        { poId, revisionId: revision.id, action: "APPROVE", actorId: ctx.id },
        { poId, revisionId: revision.id, action: "ISSUE", actorId: ctx.id, comment: alloc.poNumber },
      ],
    });
    issuedRevisionIds.push(revision.id);

    return { poNumber: alloc.poNumber, placeholderPoNumber, revisionIds: issuedRevisionIds };
  });

  await logAudit({
    actorId: ctx.id, action: "PO_APPROVED_AND_ISSUED", entityType: "PurchaseOrder", entityId: poId,
    newValues: result,
  });
  return result;
}

/** Create a new revision without modifying or deleting the original revision/PDF. */
export async function createRevision(ctx: AuthContext, poId: string, rawInput: unknown, reason: string) {
  requirePermission(ctx, PERMISSIONS.REVISE_PO);
  if (!reason?.trim()) throw new PoWorkflowError(400, "Revision reason is required");
  const input = poInputSchema.parse(rawInput);

  const revision = await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: poId },
      include: { customer: true, vendor: true, customerPoRef: true },
    });
    if (po.status !== "APPROVED" || !po.basePoNumber) {
      throw new PoWorkflowError(409, "Revisions can only be created for issued purchase orders");
    }
    const company = await tx.company.findFirstOrThrow({ orderBy: { updatedAt: "desc" } });
    const treatment = determineTaxTreatment({
      supplierStateCode: po.vendor?.stateCode,
      placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? po.customer.stateCode,
      taxRate: input.items[0]?.taxRate ?? "18.00",
      explicitTreatment: (input.taxTreatment as TaxTreatment | null) ?? null,
    });
    const { lines, totals, computedLines } = computeLineSnapshots(input, treatment);
    const nextRevisionNo = po.currentRevisionNo + 1;
    const revisionLabel = `Rev ${String(nextRevisionNo).padStart(2, "0")}`;
    const approval: ApprovalSnapshot = {
      approved: true, approvedById: ctx.id, approvedByName: ctx.name, approvedAt: new Date().toISOString(),
      revisionLabel, templateVersion: po.poType === "VENDOR" ? company.vendorTemplateVersion : company.placeholderTemplateVersion,
      poType: po.poType, isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
    };
    const snapshot: PoPdfSnapshot = {
      poType: po.poType,
      poNumber: po.basePoNumber, // original base PO number is retained
      poDate: formatPoDate(parseBusinessDate(input.poDate)!),
      deliveryDue: formatPoDate(parseBusinessDate(input.deliveryDue)!),
      paymentTerms: input.paymentTerms,
      currency: input.currency,
      company: companyToSnapshot(company),
      vendor: po.vendor ? partyToSnapshot(po.vendor) : null,
      customer: partyToSnapshot(po.customer),
      orderReference: {
        endCustomerName: po.customer.name,
        endCustomerGstin: po.customer.gstin,
        customerPoRef: po.customerPoRef?.placeholderPoNumber ?? po.customerPoRef?.originalPoNumber ?? "N/A",
        servicePlatform: input.servicePlatform,
        tenantAccountId: input.tenantAccountId,
        orderAction: input.orderAction,
        domain: input.domain,
        sourceCode: input.placeholderSource ?? po.sourceCode,
        sourceReference: input.sourceReference,
        isPlaceholder: po.poType === "INTERNAL_PLACEHOLDER",
        customerBillingEmail: po.customer.billingEmail ?? po.customer.apEmail ?? null,
      },
      items: lines,
      financial: financialSnapshot(totals),
      approval,
      notes: input.notes,
    };
    const data = {
      snapshot,
      lines,
      totals,
      computedLines,
      poDate: parseBusinessDate(input.poDate)!,
      deliveryDue: parseBusinessDate(input.deliveryDue)!,
    };
    const created = await persistRevision(
      tx, { poId, poNumber: po.basePoNumber, revisionNo: nextRevisionNo, revisionReason: reason.trim(), createdById: ctx.id },
      data, po.poType, approval.templateVersion,
    );
    await tx.purchaseOrder.update({
      where: { id: poId, status:"APPROVED",currentRevisionNo:po.currentRevisionNo },
      data: { currentRevisionNo: nextRevisionNo, subtotal: totals.subtotal, gstAmount: totals.gstAmount, grandTotal: totals.grandTotal, amountInWords: totals.amountInWords },
    });
    await tx.purchaseOrderApproval.create({ data: { poId, revisionId: created.id, action: "REVISE", actorId: ctx.id, comment: reason.trim() } });
    return created;
  });
  await logAudit({ actorId: ctx.id, action: "PO_REVISION_CREATED", entityType: "PurchaseOrderRevision", entityId: revision.id, newValues: { poId, revisionLabel: revision.revisionLabel, reason } });
  return revision;
}

/** Status-based cancellation only. Never deletes the PO or alters archived PDFs. */
export async function cancelPo(ctx: AuthContext, poId: string, reason: string) {
  requirePermission(ctx, PERMISSIONS.CANCEL_PO);
  if (!reason?.trim()) throw new PoWorkflowError(400, "Cancellation reason is required");
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new PoWorkflowError(404, "Purchase order not found");
  if (po.status === "CANCELLED") throw new PoWorkflowError(409, "Purchase order is already cancelled");
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.purchaseOrder.update({
      where: { id: poId,status:"APPROVED",softDeletedAt:null },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason.trim() },
    });
    await tx.purchaseOrderApproval.create({ data: { poId, action: "CANCEL", actorId: ctx.id, comment: reason.trim() } });
    return result;
  });
  await logAudit({ actorId: ctx.id, action: "PO_CANCELLED", entityType: "PurchaseOrder", entityId: poId, previousValues: { status: po.status }, newValues: { status: "CANCELLED", reason } });
  return updated;
}

export async function duplicatePo(ctx: AuthContext, sourcePoId: string) {
  requirePermission(ctx, PERMISSIONS.CREATE_PO);
  const source = await prisma.purchaseOrder.findUnique({
    where: { id: sourcePoId },
    include: { draftItems: { orderBy: { lineNo: "asc" } }, revisions: { orderBy: { revisionNo: "desc" }, take: 1, include: { items: { orderBy: { lineNo: "asc" } } } } },
  });
  if (!source || source.softDeletedAt) throw new PoWorkflowError(404, "Purchase order not found");
  const items = source.revisions[0]?.items ?? source.draftItems;
  const created = await prisma.$transaction(async (tx) => {
    const ref = await tx.customerPOReference.create({
      data: { kind: "PLACEHOLDER", customerId: source.customerId, sourceCode: source.sourceCode ?? "EMAIL", sourceReference: `Duplicated from ${source.basePoNumber ?? source.id}`, createdById: ctx.id },
    });
    return tx.purchaseOrder.create({
      data: {
        poType: source.poType,
        status: "DRAFT",
        customerId: source.customerId,
        vendorId: source.vendorId,
        customerPoReferenceId: ref.id,
        sourceCode: ref.sourceCode,
        sourceReference: ref.sourceReference,
        poDate: new Date(),
        deliveryDue: source.revisions[0]?.deliveryDue??source.deliveryDue,
        paymentTerms: source.revisions[0]?.paymentTerms??source.paymentTerms,
        currency: source.currency,
        servicePlatform: source.servicePlatform,
        tenantAccountId: source.tenantAccountId,
        orderAction: source.orderAction,
        domain: source.domain,
        taxTreatment: source.taxTreatment,
        placeOfSupplyStateCode: source.placeOfSupplyStateCode,
        subtotal: source.subtotal,
        gstAmount: source.gstAmount,
        grandTotal: source.grandTotal,
        amountInWords: source.amountInWords,
        notes: source.notes,
        createdById: ctx.id,
        draftItems: {
          create: items.map((i, idx) => ({
            lineNo: idx + 1, description: i.description, sku: i.sku, quantity: i.quantity.toString(), unit: i.unit,
            unitRate: i.unitRate.toString(), taxRate: i.taxRate.toString(), amount: i.amount.toString(),
            subscriptionStartDate: i.subscriptionStartDate, subscriptionEndDate: i.subscriptionEndDate,
            subscriptionTerm: i.subscriptionTerm, autoRenew: i.autoRenew,
          })),
        },
      },
    });
  });
  await logAudit({ actorId: ctx.id, action: "PO_DUPLICATED", entityType: "PurchaseOrder", entityId: created.id, previousValues: { sourcePoId } });
  return created;
}

/** Soft-delete DRAFTs only. No API exists to delete issued POs. */
export async function softDeleteDraft(ctx: AuthContext, poId: string) {
  requirePermission(ctx, PERMISSIONS.EDIT_DRAFT);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new PoWorkflowError(404, "Purchase order not found");
  if (po.status !== "DRAFT") {
    throw new AuthorizationError(403, "Issued, pending, or cancelled purchase orders cannot be deleted");
  }
  return prisma.$transaction(async tx=>{
    const updated=await tx.purchaseOrder.update({where:{id:poId,status:"DRAFT",softDeletedAt:null,AND:{basePoNumber:null}},data:{softDeletedAt:new Date()}});
    await logAudit({actorId:ctx.id,action:"PO_DRAFT_SOFT_DELETED",entityType:"PurchaseOrder",entityId:poId},tx);
    return updated;
  });
}

export async function getRevisionSnapshot(revisionId: string): Promise<PoPdfSnapshot | null> {
  const rev = await prisma.purchaseOrderRevision.findUnique({ where: { id: revisionId } });
  if (!rev) return null;
  return {
    poType: rev.poType,
    poNumber: rev.poNumber,
    poDate: formatPoDate(rev.poDate),
    deliveryDue: formatPoDate(rev.deliveryDue),
    paymentTerms: rev.paymentTerms,
    currency: rev.currency,
    company: rev.companySnapshot as unknown as CompanySnapshot,
    vendor: (rev.vendorSnapshot as unknown as PartySnapshot | null) ?? null,
    customer: rev.customerSnapshot as unknown as PartySnapshot,
    orderReference: rev.orderReferenceSnapshot as unknown as OrderReferenceSnapshot,
    items: rev.lineItemSnapshot as unknown as PoLineSnapshot[],
    financial: rev.financialSnapshot as unknown as FinancialSnapshot,
    approval: rev.approvalSnapshot as unknown as ApprovalSnapshot,
  };
}
