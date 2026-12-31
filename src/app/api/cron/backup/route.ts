import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runBackup } from "@/lib/backup";
import { retryPendingDocumentJobs } from "@/lib/document-service";
import { logAudit, requestMeta } from "@/lib/audit";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const supplied = request.headers.get("x-cron-secret")
    ?? new URL(request.url).searchParams.get("key")
    ?? "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const meta = requestMeta(request);
  try {
    const retried = await retryPendingDocumentJobs();
    const backup = await runBackup({ kind: "FULL" });
    await logAudit({ action: "CRON_BACKUP_RUN", entityType: "BackupRun", entityId: backup.id, newValues: { status: backup.status, retried }, ...meta });
    return NextResponse.json({ backupId: backup.id, status: backup.status, retriedDocs: retried });
  } catch (error) {
    return NextResponse.json({ error: "Scheduled backup failed" }, { status: 500 });
  }
}
