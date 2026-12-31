import { prisma } from "@/lib/prisma";
import { requirePermission, PERMISSIONS } from "@/lib/rbac";
import { Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AuditLogsPage() {
  await requirePermission(PERMISSIONS.VIEW_AUDIT);
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { actor: { select: { email: true } } } });
  return <Card><CardHeader><CardTitle>Append-Only Audit Logs (latest 200)</CardTitle></CardHeader><CardContent className="p-0">
    <DataTable headers={["Timestamp (UTC)", "Actor", "Action", "Entity", "Entity ID", "Details"]}>
      {logs.map((l) => <tr key={l.id}>
        <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{l.createdAt.toISOString().slice(0, 19).replace("T", " ")}</td>
        <td className="px-4 py-2.5 text-xs">{l.actor?.email ?? "system"}</td>
        <td className="px-4 py-2.5 text-xs font-medium">{l.action}</td>
        <td className="px-4 py-2.5 text-xs">{l.entityType}</td>
        <td className="px-4 py-2.5 font-mono text-[10px] text-slate-400">{l.entityId ?? "—"}</td>
        <td className="max-w-md truncate px-4 py-2.5 font-mono text-[10px] text-slate-500">{l.newValues !== null && l.newValues !== undefined ? JSON.stringify(l.newValues) : ""}</td>
      </tr>)}
    </DataTable>
  </CardContent></Card>;
}
