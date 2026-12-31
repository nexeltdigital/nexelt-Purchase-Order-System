import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError } from "@/lib/api";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.VIEW_AUDIT);
    const sp = new URL(request.url).searchParams;
    const where: Prisma.AuditLogWhereInput = {};
    if (sp.get("action")) where.action = { contains: sp.get("action")! };
    if (sp.get("entityType")) where.entityType = sp.get("entityType")!;
    const items = await prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 });
    return NextResponse.json({ items });
  } catch (error) {
    return apiError(error);
  }
}
