"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardContent, CardHeader, CardTitle, DataTable, Input, Label } from "@/components/ui/primitives";

interface SequenceRow { family: string; year: number; lastValue: number }

export function AdminNumberingForm({ initialVendorStart, initialInternalStart, sequences }: {
  initialVendorStart: string; initialInternalStart: string; sequences: SequenceRow[];
}) {
  const [vendorStart, setVendorStart] = useState(initialVendorStart);
  const [internalStart, setInternalStart] = useState(initialInternalStart);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setError(""); setMessage(""); setBusy(true);
    if([vendorStart, internalStart].some(v=> !/^\d{1,5}$/.test(v))){setBusy(false);setError("Enter a whole number from 0 to 99999 in each field.");return}
    try {
    const res = await fetch("/api/admin/settings?section=numbering", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "numbering", data: { vendorStartValue: Number(vendorStart), internalStartValue: Number(internalStart) } }),
    });
    const d = await res.json().catch(() => ({}));

    if (!res.ok) setError(d.error ?? "Could not save");
    else setMessage(d.warning ?? "Saved");
    } catch {setError("Unable to confirm settings. Reload before retrying.")} finally {setBusy(false)}
  }

  return (
    <div className="max-w-2xl space-y-5">
      {error && <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}
      {message && <Alert tone="amber"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</Alert>}
      <Card>
        <CardHeader><CardTitle>Initial Sequence Start Values</CardTitle><ShieldCheck className="h-4 w-4 text-success" /></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs leading-5 text-muted">
            Configurable starting point for a fresh sequence year (default 0 gives first number 00001). Start values apply only before any number has been allocated in that year; counters are never reset or decreased.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="vendor-start">Vendor first sequence value (0 starts at 1)</Label><Input id="vendor-start" type="number" min={0} max={99999} value={vendorStart} onChange={(e) => setVendorStart(e.target.value)} /></div>
            <div><Label htmlFor="internal-start">Internal first sequence value (0 starts at 1)</Label><Input id="internal-start" type="number" min={0} max={99999} value={internalStart} onChange={(e) => setInternalStart(e.target.value)} /></div>
          </div>
          <Button variant="outline" size="sm" disabled={busy} onClick={()=>window.location.reload()}>Cancel</Button> <Button size="sm" onClick={save} disabled={busy}>{busy ? "Saving..." : "Save Settings"}</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Active Yearly Counters</CardTitle></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Family", "Year", "Last Allocated"]}>
            {sequences.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-8 text-center text-sm text-muted">No numbers allocated yet.</td></tr>
            ) : sequences.map((s) => (
              <tr key={`${s.family}-${s.year}`} className="hover:bg-surface-hover">
                <td className="px-4 py-3 font-medium text-ink">{s.family}</td>
                <td className="px-4 py-3 tabular-nums text-muted">{s.year}</td>
                <td className="px-4 py-3 font-mono text-xs font-medium text-brand-ink">{String(s.lastValue).padStart(5, "0")}</td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}
