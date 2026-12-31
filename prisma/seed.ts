/**
 * NON-DESTRUCTIVE, IDEMPOTENT SEED.
 * Only upserts master/reference configuration. Never deletes or modifies
 * purchase orders, revisions, documents, sequence counters, or audit logs.
 * No default production password is ever created.
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PERMISSIONS } from "../src/lib/rbac";

const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL or MIGRATION_DATABASE_URL is required for seed");
const prisma = new PrismaClient({ adapter: new PrismaMariaDb(url, { useTextProtocol: true }) });

async function main() {
  const roles = [
    { code: "MASTER_ADMIN" as const, name: "Master Admin", description: "Full administrative and approval access" },
    { code: "PO_STAFF" as const, name: "PO Staff", description: "Create, edit drafts, submit POs, manage masters" },
    { code: "VIEWER" as const, name: "Viewer", description: "Read-only access to authorized documents" },
  ];
  const roleMap = new Map<string, string>();
  for (const role of roles) {
    const r = await prisma.role.upsert({ where: { code: role.code }, create: role, update: { name: role.name, description: role.description } });
    roleMap.set(role.code, r.id);
  }

  const permissionCodes = Object.values(PERMISSIONS);
  const permMap = new Map<string, string>();
  for (const code of permissionCodes) {
    const p = await prisma.permission.upsert({ where: { code }, create: { code }, update: {} });
    permMap.set(code, p.id);
  }
  for (const [roleCode, roleId] of roleMap) {
    for (const [permCode, permId] of permMap) {
      const allowed = roleCode === "MASTER_ADMIN"
        || (roleCode === "PO_STAFF" && ![
          PERMISSIONS.APPROVE_PO, PERMISSIONS.CANCEL_PO, PERMISSIONS.REVISE_PO,
          PERMISSIONS.MANAGE_USERS, PERMISSIONS.MANAGE_COMPANY, PERMISSIONS.MANAGE_NUMBERING,
          PERMISSIONS.VIEW_AUDIT, PERMISSIONS.MANAGE_BACKUP,
        ].includes(permCode as never))
        || (roleCode === "VIEWER" && [PERMISSIONS.VIEW, PERMISSIONS.DOWNLOAD_DOCUMENT].includes(permCode as never));
      if (allowed) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId, permissionId: permId } },
          create: { roleId, permissionId: permId },
          update: {},
        });
      }
    }
  }

  await prisma.company.upsert({
    where: { id: "nexelt-company-master" },
    create: {
      id: "nexelt-company-master",
      name: "Nexelt Digital Private Limited",
      addressLines: [
        "B-509, Titanium Heights,",
        "Opp. Vodafone House, Corporate Road,",
        "Prahladnagar, Ahmedabad - 380015,",
        "Gujarat, India.",
      ],
      city: "Ahmedabad", state: "Gujarat", stateCode: "24", pinCode: "380015", country: "India",
      phone: "+91 812 867 1233", gstin: "24AAFCN8884R1ZF",
      defaultCurrency: "INR", defaultPaymentTerms: "Net 30", timezone: "Asia/Kolkata",
      pdfFooterText: "This document is system generated and approved on system. Physical Signature is not required.",
      vendorTemplateVersion: "VENDOR-PO-1.0", placeholderTemplateVersion: "INTERNAL-PO-1.0",
    },
    update: {}, // Never overwrite existing company configuration on re-seed
  });

  const actions: Array<[string, string]> = [
    ["NEW_SUBSCRIPTION", "New Subscription"],
    ["RENEWAL", "Renewal"],
    ["ADDITIONAL_SEATS", "Additional Seats"],
    ["UPGRADE", "Upgrade"],
    ["DOWNGRADE", "Downgrade"],
    ["ANNUAL_COMMITMENT", "Annual Commitment"],
  ];
  for (const [index, [code, label]] of actions.entries()) {
    await prisma.orderAction.upsert({ where: { code }, create: { code, label, sortOrder: index + 1 }, update: {} });
  }

  const settings: Array<[string, unknown, string]> = [
    ["po_numbering.vendor_start_value", { startValue: 0 }, "Last used vendor PO sequence for the current calendar year; next issued = startValue + 1. Confirm before live issuance."],
    ["po_numbering.internal_start_value", { startValue: 0 }, "Last used internal placeholder PO sequence for the current calendar year; next issued = startValue + 1."],
    ["po_approval.required", { required: true, approverRole: "MASTER_ADMIN" }, "Master Admin approval required before official number allocation and PDF issuance."],
    ["po_placeholder.labeling", { mode: "REFERENCE_PDF_LITERAL", disclosureBanner: true }, "Internal placeholder follows reference column layout with explicit non-genuine-PO banner."],
    ["po_allocation.event", { family: "BOTH", event: "APPROVAL_ISSUANCE" }, "Official numbers for both families allocated in the issuance transaction."],
  ];
  for (const [key, value, description] of settings) {
    await prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: value as object, description, updatedById: process.env.SEED_ACTOR_ID ?? null },
      update: {}, // Never overwrite configured live values
    });
  }

  // Example vendor from the reference PDF only; no fabricated customers.
  let actorId = process.env.SEED_ACTOR_ID;
  if (!actorId) {
    const anyUser = await prisma.user.findFirst({ select: { id: true } });
    actorId = anyUser?.id;
  }
  if (actorId) {
    await prisma.vendor.upsert({
      where: { vendorCode: "RED" },
      create: {
        vendorCode: "RED", name: "Redington Limited", legalName: "Redington Limited", gstin: "33AABCR0347P1ZA",
        addressLine1: "C/O. Proconnect Supply Chain Solution Ltd",
        addressLine2: "No.79, Kilmudalambudu Panpakkam Village",
        addressLine3: "Gummidipundi, Thiruvallur District",
        city: "Chennai", state: "Tamilnadu", stateCode: "33", pinCode: "601206", country: "India",
        defaultPaymentTerms: "Net 30", createdById: actorId, updatedById: actorId,
      },
      update: {},
    });
    await prisma.product.upsert({
      where: { sku: "M365-BUS-STD-A" },
      create: {
        sku: "M365-BUS-STD-A", name: "Microsoft 365 Business Standard",
        description: "Microsoft 365 Business Standard (CSP)",
        servicePlatform: "Microsoft 365 (CSP)", defaultUnit: "Seat",
        defaultPurchaseRate: "950.00", defaultGstRate: "18.00",
        subscriptionType: "Annual", billingFrequency: "Annual", defaultCommitmentPeriod: "12 Months",
        createdById: actorId, updatedById: actorId,
      },
      update: {},
    });
  }

  // Create an initial Master Admin ONLY when explicitly supplied via secure env.
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL;
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) throw new Error("INITIAL_ADMIN_PASSWORD must be at least 12 characters");
    const existing = await prisma.user.findUnique({ where: { email: adminEmail.toLowerCase() } });
    if (!existing) {
      const admin = await prisma.user.create({
        data: {
          email: adminEmail.toLowerCase(),
          name: process.env.INITIAL_ADMIN_NAME ?? "Master Admin",
          passwordHash: await bcrypt.hash(adminPassword, 12),
          mustChangePassword: true,
          roles: { create: [{ roleId: roleMap.get("MASTER_ADMIN")! }] },
        },
      });
      console.log(`Created initial Master Admin: ${admin.email}`);
    }
  } else {
    console.log("No initial admin created. Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (12+ chars) in a secure environment to bootstrap access.");
  }
  console.log("Non-destructive seed complete.");
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
