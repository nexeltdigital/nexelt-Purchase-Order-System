import { beforeAll, describe, expect, it, afterAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, permissionsForRoles, type AuthContext } from "@/lib/rbac-core";
import {
  approveAndIssuePo,
  createDraftPo,
  createRevision,
  duplicatePo,
  getRevisionSnapshot,
  rejectPo,
  requestChangesPo,
  resubmitPo,
  submitPo,
  updateChangesRequestedPo,
  updateDraftPo,
  updatePendingPo,
} from "@/lib/po-service";
import { renderPoPdf } from "@/lib/pdf/po-pdf";
import { toDateInput } from "@/lib/utils";
import { norm, pdfText } from "../helpers/pdf-text";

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

const tag = "RV" + Date.now().toString().slice(-7);
let admin: AuthContext;
let staff: AuthContext;
let otherStaff: AuthContext;
let customerId: string;
let vendorId: string;
let skuA: string;
let skuB: string;

async function ctxFor(email: string, role: "MASTER_ADMIN" | "PO_STAFF"): Promise<AuthContext> {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roles: [role],
    permissions: permissionsForRoles([role]),
  };
}

function poInput(overrides: {
  sku?: string; quantity?: string; unitRate?: string;
  poType?: "VENDOR" | "INTERNAL_PLACEHOLDER";
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
} = {}) {
  const poType = overrides.poType ?? "VENDOR";
  return {
    poType,
    customerId,
    vendorId: poType === "VENDOR" ? vendorId : null,
    customerPoAvailability: "ORIGINAL" as const,
    originalPoNumber: "CUST-" + tag,
    originalPoDate: "2027-01-02",
    placeholderSource: null,
    sourceReference: null,
    poDate: "2027-01-02",
    deliveryDue: "2027-01-05",
    paymentTerms: "Net 30",
    currency: "INR",
    servicePlatform: "Cloud",
    tenantAccountId: null,
    orderAction: null,
    domain: null,
    taxTreatment: null,
    placeOfSupplyStateCode: "24",
    notes: "Approval review test",
    items: [
      {
        lineNo: 1,
        description: "Review test line",
        sku: overrides.sku ?? skuA,
        quantity: overrides.quantity ?? "2",
        unit: "Seat",
        unitRate: overrides.unitRate ?? "100.00",
        taxRate: "18.00",
        subscriptionStartDate: overrides.subscriptionStartDate ?? null,
        subscriptionEndDate: overrides.subscriptionEndDate ?? null,
        subscriptionTerm: "Annual",
        autoRenew: false,
      },
    ],
  };
}

beforeAll(async () => {
  await prisma.permission.createMany({
    data: Object.values(PERMISSIONS).map((p) => ({ code: p })),
    skipDuplicates: true,
  });
  const allPermissions = await prisma.permission.findMany();
  const permissionIds = new Map(allPermissions.map((p) => [p.code, p.id]));
  const roleDefs = [
    { code: "MASTER_ADMIN" as const, name: "Master Admin" },
    { code: "PO_STAFF" as const, name: "PO Staff" },
  ];
  for (const def of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: def.code },
      create: { code: def.code, name: def.name },
      update: {},
    });
    for (const perm of permissionsForRoles([def.code])) {
      const permissionId = permissionIds.get(perm);
      if (!permissionId) throw new Error("Missing seeded permission " + perm);
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        create: { roleId: role.id, permissionId },
        update: {},
      });
    }
  }
  const roles = await prisma.role.findMany({ where: { code: { in: ["MASTER_ADMIN", "PO_STAFF"] } } });
  const adminRole = roles.find((r) => r.code === "MASTER_ADMIN")!;
  const staffRole = roles.find((r) => r.code === "PO_STAFF")!;
  const users = [
    { email: `admin-${tag}@example.test`, name: "Review Admin", roleId: adminRole.id },
    { email: `staff-${tag}@example.test`, name: "Review Creator", roleId: staffRole.id },
    { email: `other-${tag}@example.test`, name: "Review Other Staff", roleId: staffRole.id },
  ];
  for (const u of users) {
    const user = await prisma.user.create({
      data: { email: u.email, name: u.name, passwordHash: "$2b$12$invalidhashforreviewtestonly00000000000000000000000000" },
    });
    await prisma.userRole.create({ data: { userId: user.id, roleId: u.roleId } });
  }
  admin = await ctxFor(users[0]!.email, "MASTER_ADMIN");
  staff = await ctxFor(users[1]!.email, "PO_STAFF");
  otherStaff = await ctxFor(users[2]!.email, "PO_STAFF");

  const company = await prisma.company.findFirst();
  if (!company) {
    await prisma.company.create({
      data: {
        name: "Review Test Company",
        addressLines: ["1 Test Street"],
        city: "Surat",
        state: "Gujarat",
        stateCode: "24",
        pinCode: "395001",
        country: "India",
        phone: "0123456789",
        gstin: "24ABCDE1234F1Z5",
        pdfFooterText: "Test footer",
      },
    });
  }
  const author = { createdById: admin.id, updatedById: admin.id };
  customerId = (await prisma.customer.create({
    data: {
      ...author, customerCode: "RC" + tag, name: "Review Customer " + tag,
      addressLine1: "Customer Street", city: "Surat", state: "Gujarat", stateCode: "24",
    },
  })).id;
  vendorId = (await prisma.vendor.create({
    data: {
      ...author, vendorCode: "RV" + tag, name: "Review Vendor " + tag, gstin: "24ABCDE1234F1Z5",
      addressLine1: "Vendor Street", city: "Surat", state: "Gujarat", stateCode: "24",
    },
  })).id;
  skuA = "SKU-A-" + tag;
  skuB = "SKU-B-" + tag;
  await prisma.product.createMany({
    data: [
      { ...author, sku: skuA, name: "Review Product A", servicePlatform: "Cloud", defaultPurchaseRate: "100.00", defaultGstRate: "18.00" },
      { ...author, sku: skuB, name: "Review Product B", servicePlatform: "Cloud", defaultPurchaseRate: "50.00", defaultGstRate: "18.00" },
    ],
  });
});

describe("isolated PO approval review workflow", () => {
  it("denies staff admin edit and approval, then admin edits pending PO and issues it", async () => {
    const draft = await createDraftPo(staff, poInput());
    await submitPo(staff, draft.id);
    expect((await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("PENDING_APPROVAL");

    const corrected = poInput({ sku: skuB, quantity: "3", unitRate: "50.00" });
    await expect(updatePendingPo(staff, draft.id, corrected)).rejects.toMatchObject({ status: 403 });
    await expect(approveAndIssuePo(staff, draft.id)).rejects.toMatchObject({ status: 403 });

    const edited = await updatePendingPo(admin, draft.id, corrected);
    expect(edited.status).toBe("PENDING_APPROVAL");
    expect(edited.subtotal.toNumber()).toBe(150);
    expect(edited.gstAmount.toNumber()).toBe(27);
    expect(edited.grandTotal.toNumber()).toBe(177);
    expect(edited.basePoNumber).toBeNull();

    const approvals = await prisma.purchaseOrderApproval.findMany({ where: { poId: draft.id } });
    expect(approvals.some((a) => a.action === "ADMIN_EDIT" && a.actorId === admin.id)).toBe(true);

    const issued = await approveAndIssuePo(admin, draft.id);
    expect(issued.poNumber).toMatch(/^PO-RVRV\d+-\d{2}-\d{5}$/);
    const final = await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: draft.id } });
    expect(final.status).toBe("APPROVED");
    expect(final.currentRevisionNo).toBe(1);
    const audit = await prisma.auditLog.findMany({ where: { entityId: draft.id } });
    expect(audit.some((a) => a.action === "PO_PENDING_ADMIN_EDITED")).toBe(true);
    expect(audit.some((a) => a.action === "PO_APPROVED_AND_ISSUED")).toBe(true);
  });

  it("requests changes with remarks, creator edits and resubmits, then admin approves", async () => {
    const draft = await createDraftPo(staff, poInput());
    await submitPo(staff, draft.id);

    await expect(requestChangesPo(staff, draft.id, "Incorrect SKU selected")).rejects.toMatchObject({ status: 403 });
    await expect(rejectPo(staff, draft.id, "Not approved")).rejects.toMatchObject({ status: 403 });

    const returned = await requestChangesPo(admin, draft.id, "Incorrect SKU selected. Please correct the SKU and resubmit.");
    expect(returned.status).toBe("CHANGES_REQUESTED");
    const remark = await prisma.purchaseOrderApproval.findFirstOrThrow({
      where: { poId: draft.id, action: "REQUEST_CHANGES" },
    });
    expect(remark.comment).toBe("Incorrect SKU selected. Please correct the SKU and resubmit.");
    expect(remark.actorId).toBe(admin.id);

    const corrected = poInput({ sku: skuB, quantity: "4", unitRate: "50.00" });
    await expect(updateChangesRequestedPo(otherStaff, draft.id, corrected)).rejects.toMatchObject({ status: 403 });
    await expect(resubmitPo(otherStaff, draft.id)).rejects.toMatchObject({ status: 403 });

    const saved = await updateChangesRequestedPo(staff, draft.id, corrected);
    expect(saved.status).toBe("CHANGES_REQUESTED");
    expect(saved.subtotal.toNumber()).toBe(200);
    expect(saved.gstAmount.toNumber()).toBe(36);
    expect(saved.grandTotal.toNumber()).toBe(236);

    const resubmitted = await resubmitPo(staff, draft.id);
    expect(resubmitted.status).toBe("PENDING_APPROVAL");
    const issued = await approveAndIssuePo(admin, draft.id);
    expect(issued.poNumber).toMatch(/^PO-RVRV\d+-\d{2}-\d{5}$/);

    const history = await prisma.purchaseOrderApproval.findMany({ where: { poId: draft.id }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.action)).toEqual(expect.arrayContaining(["SUBMIT", "REQUEST_CHANGES", "CREATOR_EDIT", "RESUBMIT", "APPROVE", "ISSUE"]));
  });

  it("rejects a pending PO with reason, preserves records, and blocks issuance", async () => {
    const draft = await createDraftPo(staff, poInput());
    await submitPo(staff, draft.id);
    const rejected = await rejectPo(admin, draft.id, "Duplicate purchase order");
    expect(rejected.status).toBe("REJECTED");

    const rejection = await prisma.purchaseOrderApproval.findFirstOrThrow({
      where: { poId: draft.id, action: "REJECT" },
    });
    expect(rejection.comment).toBe("Duplicate purchase order");
    expect(rejection.actorId).toBe(admin.id);
    expect(rejection.createdAt).toBeInstanceOf(Date);

    await expect(approveAndIssuePo(admin, draft.id)).rejects.toMatchObject({ status: 409 });
    await expect(requestChangesPo(admin, draft.id, "Reopen")).rejects.toMatchObject({ status: 409 });
    const preserved = await prisma.purchaseOrder.findUniqueOrThrow({ where: { id: draft.id } });
    expect(preserved.status).toBe("REJECTED");
    expect(preserved.basePoNumber).toBeNull();
  });
});

describe("annual subscription dates across vendor and internal PO workflows", () => {
  for (const poType of ["VENDOR", "INTERNAL_PLACEHOLDER"] as const) {
    it(`persists, preserves, recalculates, duplicates, revises and prints dates for ${poType}`, async () => {
      const draft = await createDraftPo(staff, poInput({
        poType, subscriptionStartDate: "2027-01-02", subscriptionEndDate: "2028-01-01",
      }));
      const line = () => prisma.purchaseOrderDraftItem.findFirstOrThrow({ where: { purchaseOrderId: draft.id } });
      let row = await line();
      expect(toDateInput(row.subscriptionStartDate)).toBe("2027-01-02");
      expect(toDateInput(row.subscriptionEndDate)).toBe("2028-01-01");

      // Manual end-date adjustment for special periods is preserved.
      await updateDraftPo(staff, draft.id, poInput({
        poType, subscriptionStartDate: "2027-01-02", subscriptionEndDate: "2028-03-31",
      }));
      row = await line();
      expect(toDateInput(row.subscriptionStartDate)).toBe("2027-01-02");
      expect(toDateInput(row.subscriptionEndDate)).toBe("2028-03-31");

      // Changing the start date recalculates the annual end date (leap year).
      await updateDraftPo(staff, draft.id, poInput({
        poType, subscriptionStartDate: "2027-03-01", subscriptionEndDate: "2028-02-29",
      }));
      row = await line();
      expect(toDateInput(row.subscriptionStartDate)).toBe("2027-03-01");
      expect(toDateInput(row.subscriptionEndDate)).toBe("2028-02-29");

      // Server rejects an end date earlier than the start date on every edit path.
      await expect(updateDraftPo(staff, draft.id, poInput({
        poType, subscriptionStartDate: "2027-01-02", subscriptionEndDate: "2027-01-01",
      }))).rejects.toThrow();

      await submitPo(staff, draft.id);
      await approveAndIssuePo(admin, draft.id);
      const issued = await prisma.purchaseOrder.findUniqueOrThrow({
        where: { id: draft.id },
        include: { revisions: { orderBy: { revisionNo: "desc" }, take: 1, include: { items: true } } },
      });
      const rev1 = issued.revisions[0]!;
      expect(toDateInput(rev1.items[0]?.subscriptionStartDate)).toBe("2027-03-01");
      expect(toDateInput(rev1.items[0]?.subscriptionEndDate)).toBe("2028-02-29");
      const snap1 = await getRevisionSnapshot(rev1.id);
      expect(snap1?.items[0]?.subscriptionStartDate).toBe("01-Mar-2027");
      expect(snap1?.items[0]?.subscriptionEndDate).toBe("29-Feb-2028");
      expect(norm(pdfText(await renderPoPdf(snap1!)))).toContain(
        norm("Term: 01-Mar-2027 to 29-Feb-2028 | Auto-renew: Off"),
      );

      // Duplicate copies the dates; editing the duplicate can recalculate them independently.
      const dup = await duplicatePo(staff, draft.id);
      const dupRow = await prisma.purchaseOrderDraftItem.findFirstOrThrow({ where: { purchaseOrderId: dup.id } });
      expect(toDateInput(dupRow.subscriptionStartDate)).toBe("2027-03-01");
      expect(toDateInput(dupRow.subscriptionEndDate)).toBe("2028-02-29");
      await updateDraftPo(staff, dup.id, poInput({
        poType, subscriptionStartDate: "2028-02-29", subscriptionEndDate: "2029-02-28",
      }));
      const dupEdited = await prisma.purchaseOrderDraftItem.findFirstOrThrow({ where: { purchaseOrderId: dup.id } });
      expect(toDateInput(dupEdited.subscriptionStartDate)).toBe("2028-02-29");
      expect(toDateInput(dupEdited.subscriptionEndDate)).toBe("2029-02-28");

      // Revision form dates are stored on the new revision without altering Rev 01.
      await createRevision(admin, draft.id, poInput({
        poType, subscriptionStartDate: "2027-01-02", subscriptionEndDate: "2028-01-01",
      }), "Correct subscription period");
      const rev2 = await prisma.purchaseOrderRevision.findFirstOrThrow({
        where: { purchaseOrderId: draft.id, revisionNo: 2 }, include: { items: true },
      });
      expect(toDateInput(rev2.items[0]?.subscriptionStartDate)).toBe("2027-01-02");
      expect(toDateInput(rev2.items[0]?.subscriptionEndDate)).toBe("2028-01-01");
      const snap2 = await getRevisionSnapshot(rev2.id);
      expect(snap2?.items[0]?.subscriptionStartDate).toBe("02-Jan-2027");
      expect(snap2?.items[0]?.subscriptionEndDate).toBe("01-Jan-2028");
      expect(norm(pdfText(await renderPoPdf(snap2!)))).toContain(
        norm("Term: 02-Jan-2027 to 01-Jan-2028 | Auto-renew: Off"),
      );
      const stillRev1 = await getRevisionSnapshot(rev1.id);
      expect(stillRev1?.items[0]?.subscriptionStartDate).toBe("01-Mar-2027");
      expect(stillRev1?.items[0]?.subscriptionEndDate).toBe("29-Feb-2028");
    });
  }
});
