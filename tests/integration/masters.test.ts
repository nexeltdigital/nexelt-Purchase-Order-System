import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { customerSchema, productSchema, vendorSchema } from "@/lib/validation";
import { statusFields } from "@/lib/master-status";

const url = new URL(process.env.DATABASE_URL ?? "");
if (
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/nexelt_audit_test" ||
  process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL
) {
  throw new Error("Requires matching loopback nexelt_audit_test DATABASE_URL and TEST_DATABASE_URL");
}
afterAll(async () => {
  await prisma.$disconnect();
});

describe("isolated MySQL master persistence", () => {
  it("stores defaults, handles nullable fields, and archives without deleting", async () => {
    const user = await prisma.user.findFirstOrThrow({ where: { isActive: true } });
    const tag = crypto.randomUUID().slice(0, 8).toUpperCase();
    const author = { createdById: user.id, updatedById: user.id };
    const party = {
      name: "Test " + tag,
      addressLine1: "Main Street",
      city: "Surat",
      state: "Gujarat",
      stateCode: "24",
    };
    const { stateCode, ...customerParty } = party;
    const customer = await prisma.customer.create({
      data: { ...author, ...customerSchema.parse({ ...customerParty, customerCode: "C" + tag, billingEmail: "" }) },
    });
    expect(customer.billingEmail).toBeNull();
    const vendor = await prisma.vendor.create({
      data: { ...author, stateCode, ...vendorSchema.parse({ ...customerParty, vendorCode: "V" + tag, gstin: "24abcde1234f1z5" }) },
    });
    expect(vendor.gstin).toBe("24ABCDE1234F1Z5");
    const data = {
      ...author,
      ...productSchema.parse({ sku: tag, name: party.name, servicePlatform: "Test", defaultPurchaseRate: "101.25" }),
    };
    const product = await prisma.product.create({
      data: { ...data, billingFrequency: "Yearly", defaultCommitmentPeriod: "12 months" },
    });
    const edited = await prisma.product.update({
      where: { id: product.id },
      data: productSchema.parse({ sku: tag, name: party.name + " edited", servicePlatform: "Test", defaultPurchaseRate: "101.25" }),
    });
    expect(edited).toMatchObject({ billingFrequency: "Yearly", defaultCommitmentPeriod: "12 months" });
    expect(product.defaultPurchaseRate.toString()).toBe("101.25");
    expect([product, customer, vendor].every((r) => r.isActive)).toBe(true);
    await expect(prisma.product.create({ data })).rejects.toMatchObject({ code: "P2002" });
    const archive = statusFields("archive");
    const archived = await prisma.$transaction([
      prisma.customer.update({ where: { id: customer.id }, data: archive }),
      prisma.vendor.update({ where: { id: vendor.id }, data: archive }),
      prisma.product.update({ where: { id: product.id }, data: archive }),
    ]);
    expect(archived.every((r) => r.archivedAt && !r.isActive)).toBe(true);
  });
});
