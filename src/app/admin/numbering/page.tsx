"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, Input, Label } from "@/components/ui/primitives";

export default function AdminNumberingPage() {
  const [vendorStart, setVendorStart] = useState("0");
  const [internalStart, setInternalStart] = useState("0");
  const [sequences, setSequences] = useState<Array<{ family: string; year: number; lastValue: number }>>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings").then((r) => r.json()).then((d) => {
      for (const s of d.settings ?? []) {
        if (s.key === "po_numbering.vendor_start_value") setVendorStart(String(s.value?.startValue ?? 0));
        if (s.key === "po_numbering.internal_start_value") setInternalStart(String(s.value?.startValue ?? 0));
      }
    });
  }, []);

  async function save() {
    setError(""); setMessage("");
    const res = await fetch("/api/admin/settings?section=numbering", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "numbering", data: { vendorStartValue: Number(vendorStart), internalStartValue: Number(internalStart) } }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) setError(d.error ?? "Could not save");
    else setMessage(d.warning ?? "Saved");
  }

  return <div className="space-y-5 max-w-2xl">
    <div><h1 className="text-2xl font-semibold">PO Numbering</h1>
      <p className="text-sm text-slate-500">Vendor: PO-[VND]-[YY]-[NNNNN] · Internal: INT-[SRC]-[YY]-[NNNNN]. Calendar year in Asia/Kolkata, independent global yearly sequences.</p>
    </div>
    {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    {message && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{message}</p>}
    <Card><CardHeader><CardTitle>Initial Sequence Start Values</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-xs text-slate-500">Configurable starting point for a fresh sequence year (default 0 → first number 00001). Start values apply only before any number has been allocated in that year; counters are never reset or decreased.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label>Vendor sequence start (last used)</Label><Input type="number" min={0} max={99999} value={vendorStart} onChange={(e) => setVendorStart(e.target.value)} /></div>
        <div><Label>Internal sequence start (last used)</Label><Input type="number" min={0} max={99999} value={internalStart} onChange={(e) => setInternalStart(e.target.value)} /></div>
      </div>
      <Button size="sm" onClick={save}>Save Settings</Button>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Active Yearly Counters</CardTitle></CardHeader><CardContent>
      <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Family</th><th>Year</th><th>Last Allocated</th></tr></thead>
        <tbody>{sequences.map((s, i) => <tr key={i}><td>{s.family}</td><td>{s.year}</td><td>{String(s.lastValue).padStart(5, "0")}</td></tr>)}</tbody></table>
      {sequences.length === 0 && <p className="text-xs text-slate-500">No numbers allocated yet.</p>}
    </CardContent></Card>
  </div>;
}
