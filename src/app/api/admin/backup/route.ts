import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { runBackup } from "@/lib/backup";
import { logAudit, requestMeta } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.VIEW);
    const runs = await prisma.backupRun.findMany({ orderBy: { startedAt: "desc" }, take: 50 });
    return NextResponse.json({ items: runs });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_BACKUP);
    const body = await request.json().catch(() => ({}));
    const kind = body.kind === "PRE_MIGRATION" ? "PRE_MIGRATION" : body.kind === "INCREMENTAL" ? "INCREMENTAL" : "FULL";
    const run = await runBackup({ kind, actorId: ctx.id });
    await logAudit({ actorId: ctx.id, action: "MANUAL_BACKUP_TRIGGERED", entityType: "BackupRun", entityId: run.id, ...requestMeta(request) });
    return NextResponse.json(run);
  } catch (error) {
    return apiError(error);
  }
}
