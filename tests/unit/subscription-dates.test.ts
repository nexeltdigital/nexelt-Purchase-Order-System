import { describe, expect, it } from "vitest";
import {
  addAnnualSubscriptionEndDate,
  isSubscriptionEndBeforeStart,
  isValidIsoDate,
} from "@/lib/subscription-dates";
import { formatPoDate, parseBusinessDate, toDateInput } from "@/lib/utils";
import { draftItemSchema, poInputSchema } from "@/lib/validation";

describe("annual subscription date arithmetic (timezone-safe calendar dates)", () => {
  it("computes Start + 1 calendar year - 1 day", () => {
    expect(addAnnualSubscriptionEndDate("2027-01-02")).toBe("2028-01-01");
    expect(addAnnualSubscriptionEndDate("2027-01-01")).toBe("2027-12-31");
    expect(addAnnualSubscriptionEndDate("2027-12-31")).toBe("2028-12-30");
    expect(addAnnualSubscriptionEndDate("2026-04-01")).toBe("2027-03-31");
  });

  it("handles leap years and leap days correctly", () => {
    expect(addAnnualSubscriptionEndDate("2027-03-01")).toBe("2028-02-29");
    expect(addAnnualSubscriptionEndDate("2028-02-29")).toBe("2029-02-28");
    expect(addAnnualSubscriptionEndDate("2028-01-02")).toBe("2029-01-01");
    expect(addAnnualSubscriptionEndDate("2028-12-31")).toBe("2029-12-30");
  });

  it("rejects empty or invalid calendar dates", () => {
    for (const value of ["", null, undefined, "2027-02-30", "2027-13-01", "02-01-2027", "2027-1-2"]) {
      expect(addAnnualSubscriptionEndDate(value)).toBeNull();
      expect(isValidIsoDate(value)).toBe(false);
    }
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2027-02-28")).toBe(true);
  });

  it("is independent of the host timezone", () => {
    const original = process.env.TZ;
    try {
      for (const tz of ["UTC", "Pacific/Kiritimati", "America/Los_Angeles", "Asia/Kolkata"]) {
        process.env.TZ = tz;
        expect(addAnnualSubscriptionEndDate("2027-01-02")).toBe("2028-01-01");
        expect(addAnnualSubscriptionEndDate("2027-03-01")).toBe("2028-02-29");
        expect(addAnnualSubscriptionEndDate("2028-02-29")).toBe("2029-02-28");
      }
    } finally {
      process.env.TZ = original;
    }
  });

  it("round-trips ISO strings, UTC Dates, and printed PDF dates without day shifts", () => {
    const iso = "2027-01-02";
    const end = addAnnualSubscriptionEndDate(iso)!;
    const startDb = parseBusinessDate(iso)!;
    const endDb = parseBusinessDate(end)!;
    expect(toDateInput(startDb)).toBe(iso);
    expect(toDateInput(endDb)).toBe(end);
    expect(formatPoDate(startDb)).toBe("02-Jan-2027");
    expect(formatPoDate(endDb)).toBe("01-Jan-2028");
  });

  it("detects end dates earlier than start dates", () => {
    expect(isSubscriptionEndBeforeStart("2027-01-02", "2028-01-01")).toBe(false);
    expect(isSubscriptionEndBeforeStart("2027-01-02", "2027-01-02")).toBe(false);
    expect(isSubscriptionEndBeforeStart("2027-01-02", "2027-01-01")).toBe(true);
    expect(isSubscriptionEndBeforeStart("2027-01-02", null)).toBe(false);
  });
});

describe("server-side subscription date validation", () => {
  const item = {
    lineNo: 1,
    description: "Microsoft 365 Business Standard",
    quantity: "2",
    unit: "Seat",
    unitRate: "100.00",
    taxRate: "18.00",
    subscriptionStartDate: "2027-01-02",
    subscriptionEndDate: "2028-01-01",
    subscriptionTerm: "Annual",
    autoRenew: false,
  };
  const order = {
    poType: "VENDOR" as const,
    customerId: "11111111-1111-4111-8111-111111111111",
    vendorId: "22222222-2222-4222-8222-222222222222",
    customerPoAvailability: "PLACEHOLDER" as const,
    placeholderSource: "EMAIL" as const,
    poDate: "2027-01-02",
    deliveryDue: "2027-01-05",
    paymentTerms: "Net 30",
    currency: "INR",
    items: [item],
  };

  it("accepts a valid annual period", () => {
    expect(draftItemSchema.safeParse(item).success).toBe(true);
    expect(poInputSchema.safeParse(order).success).toBe(true);
  });

  it("rejects an end date earlier than the start date", () => {
    const result = poInputSchema.safeParse({
      ...order,
      items: [{ ...item, subscriptionEndDate: "2027-01-01" }],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: ["items", 0, "subscriptionEndDate"] }),
        ]),
      );
    }
  });

  it("rejects impossible calendar dates", () => {
    expect(draftItemSchema.safeParse({ ...item, subscriptionStartDate: "2027-02-30" }).success).toBe(false);
    expect(draftItemSchema.safeParse({ ...item, subscriptionEndDate: "2027-02-30" }).success).toBe(false);
  });
});
