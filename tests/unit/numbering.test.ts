import { describe, expect, it } from "vitest";
import { formatPoNumber, isRetryableSequenceError, MAX_SEQUENCE } from "@/lib/numbering";
import { kolkataYear } from "@/lib/utils";

describe("PO numbering formats", () => {
  it("matches exact reference PDF formats", () => {
    expect(formatPoNumber({ family: "VENDOR", code: "RED", year: 26, sequence: 418 })).toBe("PO-RED-26-00418");
    expect(formatPoNumber({ family: "INTERNAL", code: "EMAIL", year: 26, sequence: 418 })).toBe("INT-EMAIL-26-00418");
    expect(formatPoNumber({ family: "INTERNAL", code: "REN", year: 26, sequence: 419 })).toBe("INT-REN-26-00419");
    expect(formatPoNumber({ family: "INTERNAL", code: "SO", year: 26, sequence: 420 })).toBe("INT-SO-26-00420");
    expect(formatPoNumber({ family: "VENDOR", code: "RED", year: 27, sequence: 1 })).toBe("PO-RED-27-00001");
  });

  it("pads sequence to exactly 5 digits and rejects invalid values", () => {
    expect(formatPoNumber({ family: "VENDOR", code: "ABC", year: 26, sequence: 99999 })).toBe("PO-ABC-26-99999");
    expect(() => formatPoNumber({ family: "VENDOR", code: "ABC", year: 26, sequence: 0 })).toThrow();
    expect(() => formatPoNumber({ family: "VENDOR", code: "ABC", year: 26, sequence: MAX_SEQUENCE + 1 })).toThrow();
    expect(() => formatPoNumber({ family: "VENDOR", code: "A-B", year: 26, sequence: 1 })).toThrow();
  });

  it("uses Asia/Kolkata calendar year for year rollover", () => {
    // 2026-12-31 18:30 UTC = 2027-01-01 00:00 IST
    expect(kolkataYear(new Date("2026-12-31T18:30:00.000Z"))).toBe(2027);
    expect(kolkataYear(new Date("2026-12-31T18:29:59.000Z"))).toBe(2026);
    expect(kolkataYear(new Date("2027-01-01T00:00:00.000Z"))).toBe(2027);
  });

  it("recognizes retryable deadlock and unique-collision errors only", () => {
    expect(isRetryableSequenceError(new Error("Deadlock found when trying to get lock"))).toBe(true);
    expect(isRetryableSequenceError({ code: "P2034" })).toBe(true);
    expect(isRetryableSequenceError(new Error("PO sequence exhausted for VENDOR in 2026"))).toBe(false);
  });
});
