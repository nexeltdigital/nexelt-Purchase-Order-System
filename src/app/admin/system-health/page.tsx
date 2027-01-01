import { Activity, Database, FileCheck2, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

function safeJson(value: unknown) {
  return JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
}

export default async function SystemHealthPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const [db, backup, failedJobs, settings] = await Promise.all([
    prisma.$queryRaw`SELECT 1 AS ok`,
    prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.documentGenerationJob.findMany({ where: { status: "FAILED" }, take: 10 }),
    prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
  ]);
  return (
    <div className="space-y-5">
      <PageHeader title="System Health" description="Live database, backup and document generation status." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Database</CardTitle><Database className="h-4 w-4 text-muted-light" /></CardHeader>
          <CardContent><Badge tone="green">Connected</Badge><p className="mt-2 text-xs text-muted">MySQL / Prisma driver adapter</p></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Latest Backup</CardTitle><ShieldCheck className="h-4 w-4 text-muted-light" /></CardHeader>
          <CardContent>
            <Badge tone={backup?.status === "SUCCESS" ? "green" : "amber"}>{backup?.status ?? "NOT RUN"}</Badge>
            <p className="mt-2 text-xs text-muted">{backup ? backup.startedAt.toISOString() : "Configure off-site backup storage"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Document PDF Failures</CardTitle><FileCheck2 className="h-4 w-4 text-muted-light" /></CardHeader>
          <CardContent>
            <Badge tone={failedJobs.length ? "red" : "green"}>{failedJobs.length}</Badge>
            <p className="mt-2 text-xs text-muted">Failed PDFs are retried idempotently by daily cron; numbers and snapshots are never re-issued.</p>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Configuration Settings</CardTitle><Activity className="h-4 w-4 text-muted-light" /></CardHeader>
        <CardContent className="space-y-2 text-xs">
          {settings.map((s) => (
            <div key={s.key} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2 last:border-0 last:pb-0">
              <span className="font-mono text-ink-secondary">{s.key}</span>
              <span className="font-mono text-ink">{JSON.stringify(s.value)}</span>
            </div>
          ))}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-light">Raw database result: {safeJson(db)}</p>
    </div>
  );
}
