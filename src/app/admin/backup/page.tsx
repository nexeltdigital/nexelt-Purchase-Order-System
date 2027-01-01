"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, DatabaseBackup, Info, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, DataTable, PageHeader } from "@/components/ui/primitives";

interface BackupRow { id: string; kind: string; status: string; startedAt: string; finishedAt: string | null; byteSize: string | number | null; sha256: string | null; errorMessage: string | null }

export default function AdminBackupPage() {
  const busyRef = useRef(false);
  const [items, setItems] = useState<BackupRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = () => fetch("/api/admin/backup").then((r) => { if(!r.ok) throw new Error(); return r.json() }).then((d) => setItems(d.items ?? []));
  useEffect(() => { load().catch(() => setMessage("Unable to load backup history")); }, []);

  async function run() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true); setMessage("");
    try {
    const res = await fetch("/api/admin/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "FULL" }) });
    const d = await res.json().catch(() => ({}));

    setMessage(res.ok ? `Backup ${d.status}` : d.error ?? "Backup failed — check off-site storage configuration");
    await load();
    } catch { setMessage("Could not confirm backup status. Refresh the history before retrying.") } finally { busyRef.current=false; setBusy(false) }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backup & Recovery"
        description="Review backup runs and checksums. Verify scheduling and off-site retention separately."
        actions={<Button onClick={run} disabled={busy}><Play className="h-4 w-4" /> {busy ? "Running..." : "Run Backup Now"}</Button>}
      />
      {message && <Alert tone="blue"><Info className="h-4 w-4 shrink-0" />{message}</Alert>}
      <Card>
        <CardHeader><CardTitle>Backup Runs <span className="text-xs font-normal text-muted">({items.length})</span></CardTitle><DatabaseBackup className="h-4 w-4 text-muted-light" /></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Started (UTC)", "Kind", "Status", "Size (bytes)", "SHA-256", "Error"]}>
            {items.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted">No backups have been executed yet.</td></tr>
            ) : items.map((b) => (
              <tr key={b.id} className="hover:bg-surface-hover">
                <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted">{b.startedAt.slice(0, 19).replace("T", " ")}</td>
                <td className="px-4 py-3 text-xs text-ink-secondary">{b.kind}</td>
                <td className="px-4 py-3"><Badge tone={b.status === "SUCCESS" ? "green" : b.status === "FAILED" ? "red" : "amber"}>{b.status}</Badge></td>
                <td className="px-4 py-3 text-xs tabular-nums text-ink-secondary">{b.byteSize ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-[10px] text-muted-light">{b.sha256?.slice(0, 20) ?? "—"}…</td>
                <td className="max-w-xs truncate px-4 py-3 text-xs text-danger-ink">{b.errorMessage ?? ""}</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Restore Verification</CardTitle><AlertCircle className="h-4 w-4 text-warning" /></CardHeader>
        <CardContent className="space-y-2 text-xs leading-5 text-ink-secondary">
          <p>Backup protection is not considered operational until an isolated restore verification succeeds and is recorded. Run <code className="rounded border border-line bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">npm run backup:restore -- --manifest-key=&lt;key&gt; --target-database-url=&lt;isolated-db-url&gt;</code> against a separate test database only.</p>
          <p>The restore script refuses to target DATABASE_URL or MIGRATION_DATABASE_URL.</p>
        </CardContent>
      </Card>
    </div>
  );
}
