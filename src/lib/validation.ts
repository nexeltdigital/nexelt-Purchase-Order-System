import { z } from "zod";
import { isSubscriptionEndBeforeStart, isValidIsoDate } from "@/lib/subscription-dates";

const email = z.string().trim().max(191).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address");
const dateStr = z.iso.date("Enter a valid date");
const decimalStr = z.string().trim().regex(/^\d{1,11}(\.\d{1,3})?$/, "Invalid decimal value");
const moneyStr = z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Invalid amount (max 2 decimals)");
const taxRateStr = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/, "Invalid GST rate");
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,24}$/, "2-24 uppercase letters, digits, _ or -");
const gstin = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 alphanumeric characters");
const optionalText = <T extends z.ZodTypeAny>(schema: T) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? null : v), schema.nullish());

export const customerSchema = z.strictObject({
  customerCode: code,
  name: z.string().trim().min(2).max(191),
  gstin: optionalText(gstin),
  addressLine1: z.string().trim().min(2).max(255),
  addressLine2: optionalText(z.string().trim().max(255)),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: optionalText(z.string().trim().regex(/^\d{6}$/, "Enter a six-digit PIN code")),
  country: z.string().trim().min(2).max(100).default("India"),
  phone: optionalText(z.string().trim().max(40)),
  billingEmail: optionalText(email),
  domain: optionalText(z.string().trim().max(191)),
  tenantAccountId: optionalText(z.string().trim().max(191)),
  notes: optionalText(z.string().max(4000)),
  isActive: z.boolean().default(true),
});

export const vendorSchema = z.strictObject({
  vendorCode: code.max(16),
  name: z.string().trim().min(2).max(191),
  gstin: gstin,
  addressLine1: z.string().trim().min(2).max(255),
  addressLine2: optionalText(z.string().trim().max(255)),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: optionalText(z.string().trim().regex(/^\d{6}$/, "Enter a six-digit PIN code")),
  country: z.string().trim().min(2).max(100).default("India"),
  phone: optionalText(z.string().trim().max(40)),
  email: optionalText(email),
  defaultPaymentTerms: z.string().trim().max(60).default("Net 30"),
  notes: optionalText(z.string().max(4000)),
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
  isActive: z.boolean().default(true),
});

export const companySchema = z.strictObject({
  name: z.string().trim().min(2).max(191),
  addressLines: z.array(z.string().trim().min(1).max(255)).min(1).max(8),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  stateCode: z.string().trim().regex(/^\d{2}$/, "Enter a two-digit state code"),
  pinCode: z.string().trim().regex(/^\d{6}$/, "Enter a six-digit PIN code"),
  country: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(5).max(40),
  gstin,
  defaultCurrency: z.string().trim().length(3).default("INR"),
  defaultPaymentTerms: z.string().trim().min(2).max(60).default("Net 30"),
  timezone: z.literal("Asia/Kolkata").default("Asia/Kolkata"),
  pdfFooterText: z.string().trim().max(500).default(
    "This document is system generated and approved on system. Physical Signature is not required.",
  ),
});

export const draftItemFields = z.strictObject({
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
  existingLineId: z.uuid().nullish(),
  autoRenew: z.boolean().default(false),
});

export const draftItemSchema = draftItemFields.superRefine((item, ctx) => {
  if (
    item.subscriptionStartDate && !isValidIsoDate(item.subscriptionStartDate)
  ) {
    ctx.addIssue({ code: "custom", path: ["subscriptionStartDate"], message: "Enter a valid subscription start date" });
  }
  if (item.subscriptionEndDate && !isValidIsoDate(item.subscriptionEndDate)) {
    ctx.addIssue({ code: "custom", path: ["subscriptionEndDate"], message: "Enter a valid subscription end date" });
  }
  if (isSubscriptionEndBeforeStart(item.subscriptionStartDate, item.subscriptionEndDate)) {
    ctx.addIssue({ code: "custom", path: ["subscriptionEndDate"], message: "Subscription end date cannot be earlier than the start date" });
  }
});

export const referenceSourceSchema = z.enum(["AUTO", "EMAIL", "REN", "SO"]);

export const discountFields = {
  discountType: z.enum(["NONE", "PERCENTAGE", "FIXED"]).default("NONE"),
  discountValue: z.string().trim().regex(/^\d{1,12}(\.\d{1,4})?$/, "Enter a non-negative discount").default("0"),
};

export const poInputSchema = z.strictObject({
  ...discountFields,
  poType: z.enum(["VENDOR", "INTERNAL_PLACEHOLDER"]),
  customerId: z.string().uuid(),
  vendorId: z.string().uuid().optional().nullable(),
  // Accepted for existing API clients. New forms omit all reference and tax fields.
  customerPoAvailability: optionalText(z.enum(["ORIGINAL", "PLACEHOLDER"])),
  originalPoNumber: z.string().trim().max(80).optional().nullable(),
  originalPoDate: optionalText(dateStr),
  placeholderSource: optionalText(referenceSourceSchema),
  sourceReference: z.string().trim().max(255).optional().nullable(),
  poDate: dateStr,
  deliveryDue: dateStr,
  paymentTerms: z.string().trim().min(2).max(60).default("Net 30"),
  currency: z.string().trim().length(3).default("INR"),
  servicePlatform: z.string().trim().max(120).optional().nullable(),
  tenantAccountId: z.string().trim().max(191).optional().nullable(),
  orderAction: z.string().trim().max(80).optional().nullable(),
  domain: z.string().trim().max(191).optional().nullable(),
  taxTreatment: optionalText(z.enum(["IGST", "CGST_SGST", "GST", "ZERO_RATED"])),
  placeOfSupplyStateCode: optionalText(z.string().trim().max(2)),
  notes: z.string().max(4000).optional().nullable(),
  items: z.array(draftItemSchema).min(1).max(100),
}).superRefine((v, ctx) => {
  if (v.poType !== "VENDOR" && v.discountType !== "NONE") {
    ctx.addIssue({ code: "custom", path: ["discountType"], message: "Only vendor orders support discounts." });
  }
  if (v.poType === "VENDOR" && !v.vendorId) {
    ctx.addIssue({ code: "custom", path: ["vendorId"], message: "Vendor is required for a vendor PO" });
  }
});

export const reviewReasonSchema = z.strictObject({
  reason: z.string().trim().min(3, "Enter a reason (at least 3 characters)").max(500, "Reason must be 500 characters or fewer"),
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
