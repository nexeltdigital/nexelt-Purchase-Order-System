import { z } from "zod";

const email = z.string().trim().max(191).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address");
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format");
const decimalStr = z.string().regex(/^\d+(\.\d{1,3})?$/, "Invalid decimal value");
const moneyStr = z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid amount (max 2 decimals)");
const taxRateStr = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Invalid GST rate");
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/, "2-24 uppercase letters, digits, _ or -");

export const customerSchema = z.strictObject({
  customerCode: code,
  name: z.string().trim().min(2).max(191),
  legalName: z.string().trim().max(191).optional().nullable(),
  gstin: z.string().trim().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 alphanumeric characters").optional().nullable(),
  addressLine1: z.string().trim().min(2).max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  stateCode: z.string().trim().regex(/^\d{2}$/).optional().nullable(),
  pinCode: z.string().trim().regex(/^\d{6}$/).optional().nullable(),
  country: z.string().trim().min(2).max(100).default("India"),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  billingEmail: email.optional().nullable(),
  apEmail: email.optional().nullable(),
  domain: z.string().trim().max(191).optional().nullable(),
  tenantAccountId: z.string().trim().max(191).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const vendorSchema = z.strictObject({
  vendorCode: code.max(16),
  name: z.string().trim().min(2).max(191),
  legalName: z.string().trim().max(191).optional().nullable(),
  gstin: z.string().trim().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 alphanumeric characters"),
  addressLine1: z.string().trim().min(2).max(255),
  addressLine2: z.string().trim().max(255).optional().nullable(),
  addressLine3: z.string().trim().max(255).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  stateCode: z.string().trim().regex(/^\d{2}$/),
  pinCode: z.string().trim().regex(/^\d{6}$/).optional().nullable(),
  country: z.string().trim().min(2).max(100).default("India"),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: email.optional().nullable(),
  defaultPaymentTerms: z.string().trim().max(60).default("Net 30"),
  notes: z.string().max(4000).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const productSchema = z.strictObject({
  sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,64}$/),
  name: z.string().trim().min(2).max(191),
  description: z.string().max(4000).optional().nullable(),
  servicePlatform: z.string().trim().min(2).max(120),
  defaultUnit: z.string().trim().min(1).max(40).default("Seat"),
  defaultPurchaseRate: moneyStr.default("0.00"),
  defaultGstRate: taxRateStr.default("18.00"),
  subscriptionType: z.string().trim().max(80).optional().nullable(),
  billingFrequency: z.string().trim().max(40).optional().nullable(),
  defaultCommitmentPeriod: z.string().trim().max(40).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const companySchema = z.strictObject({
  name: z.string().trim().min(2).max(191),
  addressLines: z.array(z.string().trim().min(1).max(255)).min(1).max(8),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  stateCode: z.string().trim().regex(/^\d{2}$/),
  pinCode: z.string().trim().regex(/^\d{6}$/),
  country: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(5).max(40),
  gstin: z.string().trim().regex(/^[0-9A-Z]{15}$/),
  defaultCurrency: z.string().trim().length(3).default("INR"),
  defaultPaymentTerms: z.string().trim().min(2).max(60).default("Net 30"),
  timezone: z.literal("Asia/Kolkata").default("Asia/Kolkata"),
  pdfFooterText: z.string().trim().max(500).default(
    "This document is system generated and approved on system. Physical Signature is not required.",
  ),
});

export const draftItemSchema = z.strictObject({
  lineNo: z.number().int().min(1).max(500),
  description: z.string().trim().min(2).max(500),
  sku: z.string().trim().max(64).optional().nullable(),
  quantity: decimalStr,
  unit: z.string().trim().min(1).max(40).default("Seat"),
  unitRate: moneyStr,
  taxRate: taxRateStr,
  subscriptionStartDate: dateStr.optional().nullable(),
  subscriptionEndDate: dateStr.optional().nullable(),
  subscriptionTerm: z.string().trim().max(120).optional().nullable(),
  autoRenew: z.boolean().default(false),
});

export const poInputSchema = z.strictObject({
  poType: z.enum(["VENDOR", "INTERNAL_PLACEHOLDER"]),
  customerId: z.string().uuid(),
  vendorId: z.string().uuid().optional().nullable(),
  customerPoAvailability: z.enum(["ORIGINAL", "PLACEHOLDER"]),
  originalPoNumber: z.string().trim().max(80).optional().nullable(),
  originalPoDate: dateStr.optional().nullable(),
  placeholderSource: z.enum(["EMAIL", "REN", "SO"]).optional().nullable(),
  sourceReference: z.string().trim().max(255).optional().nullable(),
  poDate: dateStr,
  deliveryDue: dateStr,
  paymentTerms: z.string().trim().min(2).max(60).default("Net 30"),
  currency: z.string().trim().length(3).default("INR"),
  servicePlatform: z.string().trim().max(120).optional().nullable(),
  tenantAccountId: z.string().trim().max(191).optional().nullable(),
  orderAction: z.string().trim().max(80).optional().nullable(),
  domain: z.string().trim().max(191).optional().nullable(),
  taxTreatment: z.enum(["IGST", "CGST_SGST", "GST", "ZERO_RATED"]).optional().nullable(),
  placeOfSupplyStateCode: z.string().trim().regex(/^\d{2}$/).optional().nullable(),
  notes: z.string().max(4000).optional().nullable(),
  items: z.array(draftItemSchema).min(1).max(100),
}).superRefine((v, ctx) => {
  if (v.poType === "VENDOR" && !v.vendorId) {
    ctx.addIssue({ code: "custom", path: ["vendorId"], message: "Vendor is required for a vendor PO" });
  }
  if (v.poType === "VENDOR" && v.customerPoAvailability === "PLACEHOLDER" && !v.placeholderSource) {
    ctx.addIssue({ code: "custom", path: ["placeholderSource"], message: "Source code (EMAIL/REN/SO) is required" });
  }
  if (v.customerPoAvailability === "ORIGINAL" && !v.originalPoNumber) {
    ctx.addIssue({ code: "custom", path: ["originalPoNumber"], message: "Original customer PO number is required" });
  }
});

export const sequenceSettingsSchema = z.strictObject({
  vendorStartValue: z.number().int().min(0).max(99999),
  internalStartValue: z.number().int().min(0).max(99999),
});

export const userCreateSchema = z.strictObject({
  email,
  name: z.string().trim().min(2).max(120),
  password: z.string().min(12, "Password must be at least 12 characters").max(128),
  role: z.enum(["MASTER_ADMIN", "PO_STAFF", "VIEWER"]),
  mustChangePassword: z.boolean().default(true),
});

export type CustomerInput = z.infer<typeof customerSchema>;
export type VendorInput = z.infer<typeof vendorSchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type CompanyInput = z.infer<typeof companySchema>;
export type PoInput = z.infer<typeof poInputSchema>;
export type DraftItemInput = z.infer<typeof draftItemSchema>;
