import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { companySchema, sequenceSettingsSchema } from "@/lib/validation";
import { logAudit, requestMeta } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.MANAGE_COMPANY);
    const [company, settings, orderActions] = await Promise.all([
      prisma.company.findFirst({ orderBy: { updatedAt: "desc" } }),
      prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
      prisma.orderAction.findMany({ orderBy: { sortOrder: "asc" } }),
    ]);
    return NextResponse.json({ company, settings, orderActions });
  } catch (error) {
    return apiError(error);
  }
}

const updateSchema = z.strictObject({
  section: z.enum(["company", "numbering", "approval"]),
  data: z.unknown(),
});

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const { section, data } = updateSchema.parse(await request.json());
    const ctx = await requirePermission(sectionPermission(section));
    const meta = requestMeta(request);

    if (section === "company") {
      const input = companySchema.parse(data);
      const existing = await prisma.company.findFirst({ orderBy: { updatedAt: "desc" } });
      const company = existing
        ? await prisma.company.update({ where: { id: existing.id }, data: input })
        : await prisma.company.create({ data: { ...input, pdfFooterText: input.pdfFooterText ?? "" } });
      await logAudit({ actorId: ctx.id, action: "COMPANY_SETTINGS_UPDATED", entityType: "Company", entityId: company.id, previousValues: existing, newValues: input, ...meta });
      return NextResponse.json(company);
    }
    if (section === "numbering") {
      const input = sequenceSettingsSchema.parse(data);
      await prisma.$transaction(async tx=>{
      for (const [key, startValue] of [
        ["po_numbering.vendor_start_value", input.vendorStartValue],
        ["po_numbering.internal_start_value", input.internalStartValue],
      ] as const) {
        await tx.systemSetting.upsert({
          where: { key },
          create: { key, value: { startValue }, updatedById: ctx.id },
          update: { value: { startValue }, updatedById: ctx.id },
        });
      }
      await logAudit({ actorId: ctx.id, action: "PO_NUMBERING_SETTINGS_UPDATED", entityType: "SystemSetting", newValues: input, ...meta },tx);
      });
      return NextResponse.json({ ok: true, warning: "Start values apply only to sequence years with no allocations yet; never lower an active counter." });
    }
    const approval = z.strictObject({ required: z.boolean(), approverRole: z.literal("MASTER_ADMIN") }).parse(data);
    await prisma.systemSetting.upsert({
      where: { key: "po_approval.required" },
      create: { key: "po_approval.required", value: approval, updatedById: ctx.id },
      update: { value: approval, updatedById: ctx.id },
    });
    await logAudit({ actorId: ctx.id, action: "PO_APPROVAL_SETTINGS_UPDATED", entityType: "SystemSetting", newValues: approval, ...meta });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}

function sectionPermission(section: string | null) {
  return section === "company" ? PERMISSIONS.MANAGE_COMPANY
    : section === "numbering" ? PERMISSIONS.MANAGE_NUMBERING
      : PERMISSIONS.MANAGE_COMPANY;
}
