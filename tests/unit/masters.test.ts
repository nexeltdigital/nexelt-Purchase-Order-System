import { it, expect, vi } from "vitest";
import { customerSchema } from "@/lib/validation";
import { assertSameOrigin } from "@/lib/csrf";
import { statusChange } from "@/lib/master-status";

it("clears blank customer fields without accepting administrative fields", () => {
  const values = {
    name: "Test Customer",
    customerCode: "C001",
    addressLine1: "Street",
    city: "Surat",
    state: "Gujarat",
    billingEmail: " ",
    gstin: "",
  };
  expect(customerSchema.parse(values)).toMatchObject({ billingEmail: null, gstin: null, isActive: true });
  expect(customerSchema.safeParse({ ...values, createdById: "injected" }).success).toBe(false);
  expect(statusChange.safeParse({ id: crypto.randomUUID(), action: "delete" }).success).toBe(false);
});
it("accepts the configured public origin behind a proxy and rejects forged forwarded hosts", () => {
  vi.stubEnv("AUTH_URL", "https://po.example.test");
  try {
    const request = (origin: string) =>
      new Request("http://127.0.0.1:3000/api/masters/products", {
        method: "POST",
        headers: { origin, host: "127.0.0.1:3000", "x-forwarded-host": "other.example.test" },
      });
    expect(() => assertSameOrigin(request("https://po.example.test"))).not.toThrow();
    expect(() => assertSameOrigin(request("https://other.example.test"))).toThrow();
    expect(() => assertSameOrigin(request("http://po.example.test"))).toThrow();
  } finally {
    vi.unstubAllEnvs();
  }
});
