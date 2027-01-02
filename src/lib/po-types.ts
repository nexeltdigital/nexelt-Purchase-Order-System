import type { DiscountType, TaxTreatment } from "@/lib/finance";

export interface CompanySnapshot {
  name: string;
  addressLines: string[];
  city: string;
  state: string;
  pinCode: string;
  country: string;
  phone: string;
  gstin: string;
  /** Absent on older immutable revisions. Never substitute the current company text. */
  pdfFooterText?: string;
  logoStorageKey?: string | null;
}

export interface PartySnapshot {
  name: string;
  legalName?: string | null;
  addressLines: string[];
  city: string;
  state: string;
  stateCode?: string | null;
  pinCode?: string | null;
  country?: string;
  phone?: string | null;
  email?: string | null;
  gstin?: string | null;
  billingEmail?: string | null;
  apEmail?: string | null;
}

export interface OrderReferenceSnapshot {
  endCustomerName: string;
  endCustomerGstin?: string | null;
  customerPoRef: string;
  servicePlatform?: string | null;
  tenantAccountId?: string | null;
  orderAction?: string | null;
  domain?: string | null;
  sourceCode?: string | null;
  sourceReference?: string | null;
  isPlaceholder: boolean;
  customerBillingEmail?: string | null;
}

export interface PoLineSnapshot {
  lineNo: number;
  description: string;
  sku?: string | null;
  quantity: string;
  unit: string;
  unitRate: string;
  taxRate: string;
  amount: string;
  taxableAmount?: string;
  taxTreatment: TaxTreatment;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalTaxAmount: string;
  lineTotal: string;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  subscriptionTerm?: string | null;
  autoRenew: boolean;
}

export interface FinancialSnapshot {
  // Older issued snapshots predate discounts.
  originalSubtotal?: string;
  discountType?: DiscountType;
  discountValue?: string;
  discountAmount?: string;
  subtotal: string;
  gstAmount: string;
  grandTotal: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  amountInWords: string;
}

export interface ApprovalSnapshot {
  approved: boolean;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  revisionLabel: string;
  templateVersion: string;
  poType: "VENDOR" | "INTERNAL_PLACEHOLDER";
  isPlaceholder: boolean;
  isCancellation?: boolean;
}

export interface PoPdfSnapshot {
  poType: "VENDOR" | "INTERNAL_PLACEHOLDER";
  poNumber: string;
  poDate: string;
  deliveryDue: string;
  paymentTerms: string;
  currency: string;
  company: CompanySnapshot;
  vendor?: PartySnapshot | null;
  customer: PartySnapshot;
  orderReference: OrderReferenceSnapshot;
  items: PoLineSnapshot[];
  financial: FinancialSnapshot;
  approval: ApprovalSnapshot;
  notes?: string | null;
}
