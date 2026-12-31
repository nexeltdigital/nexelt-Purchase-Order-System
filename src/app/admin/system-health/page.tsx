import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Card, CardContent, CardHeader, CardTitle, Badge } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function SystemHealthPage() {
  await requirePermission(PERMISSIONS.VIEW);
  const [db, backup, failedJobs, settings] = await Promise.all([
    prisma.$queryRaw`SELECT 1 AS ok`,
    prisma.backupRun.findFirst({ orderBy: { startedAt: "desc" } }),
    prisma.documentGenerationJob.findMany({ where: { status: "FAILED" }, take: 10 }),
    prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
  ]);
  return <div className="space-y-5">
    <h1 className="text-2xl font-semibold">System Health</h1>
    <div className="grid gap-4 sm:grid-cols-3">
      <Card><CardHeader><CardTitle>Database</CardTitle></CardHeader><CardContent><Badge tone="green">Connected</Badge><p className="mt-2 text-xs text-slate-500">MySQL / Prisma driver adapter</p></CardContent></Card>
      <Card><CardHeader><CardTitle>Latest Backup</CardTitle></CardHeader><CardContent><Badge tone={backup?.status === "SUCCESS" ? "green" : "amber"}>{backup?.status ?? "NOT RUN"}</Badge>
        <p className="mt-2 text-xs text-slate-500">{backup ? backup.startedAt.toISOString() : "Configure off-site backup storage"}</p></CardContent></Card>
      <Card><CardHeader><CardTitle>Document PDF Failures</CardTitle></CardHeader><CardContent><Badge tone={failedJobs.length ? "red" : "green"}>{failedJobs.length}</Badge>
        <p className="mt-2 text-xs text-slate-500">Failed PDFs are retried idempotently by daily cron; numbers and snapshots are never re-issued.</p></CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle>Configuration Settings</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">
      {settings.map((s) => <div key={s.key} className="flex justify-between border-b border-slate-100 pb-1.5"><span className="font-mono text-slate-600">{s.key}</span><span className="font-mono">{JSON.stringify(s.value)}</span></div>)}
    </CardContent></Card>
    <p className="text-xs text-slate-400">Raw database result: {JSON.stringify(db)}</p>
  </div>;
}
