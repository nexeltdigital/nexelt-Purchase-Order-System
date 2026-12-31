"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable } from "@/components/ui/primitives";

interface BackupRow { id: string; kind: string; status: string; startedAt: string; finishedAt: string | null; byteSize: string | number | null; sha256: string | null; errorMessage: string | null }

export default function AdminBackupPage() {
  const [items, setItems] = useState<BackupRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = () => fetch("/api/admin/backup").then((r) => r.json()).then((d) => setItems(d.items ?? []));
  useEffect(() => { load().catch(() => setMessage("Unable to load backup history")); }, []);

  async function run() {
    setBusy(true); setMessage("");
    const res = await fetch("/api/admin/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "FULL" }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    setMessage(res.ok ? `Backup ${d.status}` : d.error ?? "Backup failed — check off-site storage configuration");
    load();
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-semibold">Backup & Recovery</h1>
        <p className="text-sm text-slate-500">Daily 02:00 IST off-site encrypted backups · 30 daily / 12 weekly / 12 monthly retention · SHA-256 checksums.</p></div>
      <Button onClick={run} disabled={busy}>{busy ? "Running..." : "Run Backup Now"}</Button>
    </div>
    {message && <p className="rounded bg-slate-100 px-3 py-2 text-sm text-slate-700">{message}</p>}
    <Card><CardHeader><CardTitle>Backup Runs</CardTitle></CardHeader><CardContent className="p-0">
      <DataTable headers={["Started (UTC)", "Kind", "Status", "Size (bytes)", "SHA-256", "Error"]}>
        {items.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No backups have been executed yet.</td></tr>
          : items.map((b) => <tr key={b.id}>
            <td className="px-4 py-3 text-xs">{b.startedAt.slice(0, 19).replace("T", " ")}</td>
            <td className="px-4 py-3 text-xs">{b.kind}</td>
            <td className="px-4 py-3"><Badge tone={b.status === "SUCCESS" ? "green" : b.status === "FAILED" ? "red" : "amber"}>{b.status}</Badge></td>
            <td className="px-4 py-3 text-xs tabular-nums">{b.byteSize ?? "—"}</td>
            <td className="px-4 py-3 font-mono text-[10px] text-slate-400">{b.sha256?.slice(0, 20) ?? "—"}…</td>
            <td className="max-w-xs truncate px-4 py-3 text-xs text-red-600">{b.errorMessage ?? ""}</td>
          </tr>)}
      </DataTable>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Restore Verification</CardTitle></CardHeader><CardContent className="text-xs text-slate-600 space-y-2">
      <p>Backup protection is not considered operational until an isolated restore verification succeeds and is recorded. Run <code className="rounded bg-slate-100 px-1">npm run backup:restore -- --manifest-key=&lt;key&gt; --target-database-url=&lt;isolated-db-url&gt;</code> against a separate test database only.</p>
      <p>The restore script refuses to target DATABASE_URL or MIGRATION_DATABASE_URL.</p>
    </CardContent></Card>
  </div>;
}
