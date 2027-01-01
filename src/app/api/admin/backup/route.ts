import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { apiError, assertSameOrigin } from "@/lib/api";
import { runBackup } from "@/lib/backup";
import { logAudit, requestMeta } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.MANAGE_BACKUP);
    const runs = await prisma.backupRun.findMany({ orderBy: { startedAt: "desc" }, take: 50 });
    return NextResponse.json({ items: runs.map(run=>({...run,byteSize:run.byteSize?.toString()})) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ctx = await requirePermission(PERMISSIONS.MANAGE_BACKUP);
    const { kind } = z.strictObject({kind:z.enum(["PRE_MIGRATION","FULL"]).default("FULL")}).parse(await request.json());
    const run = await runBackup({ kind, actorId: ctx.id });
    await logAudit({ actorId: ctx.id, action: "MANUAL_BACKUP_TRIGGERED", entityType: "BackupRun", entityId: run.id, ...requestMeta(request) });
    return NextResponse.json({id:run.id,status:run.status, error:run.status==="FAILED"?"Backup failed. Check database and storage configuration.":undefined},{status:run.status==="FAILED"?503:200});
  } catch (error) {
    return apiError(error);
  }
}
