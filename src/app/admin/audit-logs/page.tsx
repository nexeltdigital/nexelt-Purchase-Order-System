import { ScrollText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Card, CardContent, CardHeader, CardTitle, DataTable, PageHeader } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  await requirePermission(PERMISSIONS.VIEW_AUDIT);
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { actor: { select: { email: true } } } });
  return (
    <div className="space-y-5">
      <PageHeader title="Audit Logs" description="Append-only record of all actions. Logs cannot be edited or deleted through the application." />
      <Card>
        <CardHeader><CardTitle>Latest {logs.length} Entries</CardTitle><ScrollText className="h-4 w-4 text-muted-light" /></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Timestamp (UTC)", "Actor", "Action", "Entity", "Entity ID", "Details"]}>
            {logs.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted">No audit entries yet.</td></tr> : logs.map((l) => (
              <tr key={l.id} className="hover:bg-surface-hover">
                <td className="whitespace-nowrap px-4 py-2.5 text-xs tabular-nums text-muted">{l.createdAt.toISOString().slice(0, 19).replace("T", " ")}</td>
                <td className="px-4 py-2.5 text-xs text-ink-secondary">{l.actor?.email ?? "system"}</td>
                <td className="px-4 py-2.5 text-xs font-medium text-ink">{l.action}</td>
                <td className="px-4 py-2.5 text-xs text-muted">{l.entityType}</td>
                <td className="px-4 py-2.5 font-mono text-[10px] text-muted-light">{l.entityId ?? "—"}</td>
                <td className="max-w-md truncate px-4 py-2.5 font-mono text-[10px] text-muted">{l.newValues !== null && l.newValues !== undefined ? JSON.stringify(l.newValues) : ""}</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}
