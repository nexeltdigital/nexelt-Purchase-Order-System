"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, Input, Label, Textarea } from "@/components/ui/primitives";

export default function AdminCompanyPage() {
  const [form, setForm] = useState<Record<string, string>>({
    name: "", addressLines: "", city: "", state: "", stateCode: "", pinCode: "",
    country: "India", phone: "", gstin: "", defaultCurrency: "INR",
    defaultPaymentTerms: "Net 30", timezone: "Asia/Kolkata",
    pdfFooterText: "This document is system generated and approved on system. Physical Signature is not required.",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings").then((r) => r.json()).then((d) => {
      if (d.company) setForm((p) => ({ ...p, ...d.company, addressLines: Array.isArray(d.company.addressLines) ? d.company.addressLines.join("\n") : "" }));
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(""); setMessage("");
    const payload = { ...form, addressLines: (form.addressLines ?? "").split("\n").map((s) => s.trim()).filter(Boolean) };
    const res = await fetch("/api/admin/settings?section=company", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section: "company", data: payload }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) setError(d.error ?? "Could not save");
    else setMessage("Company settings saved. Existing issued PDFs remain unchanged.");
  }

  return <div className="space-y-5 max-w-3xl">
    <h1 className="text-2xl font-semibold">Company Settings</h1>
    {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    {message && <p className="rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</p>}
    <Card><CardHeader><CardTitle>Company Master & PDF Footer</CardTitle></CardHeader><CardContent>
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        {["name", "city", "state", "stateCode", "pinCode", "country", "phone", "gstin", "defaultCurrency", "defaultPaymentTerms"].map((k) => (
          <div key={k}><Label>{k.replace(/([A-Z])/g, " $1")}</Label><Input value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required /></div>
        ))}
        <div className="sm:col-span-2"><Label>Address Lines (one per line)</Label><Textarea value={form.addressLines} onChange={(e) => setForm({ ...form, addressLines: e.target.value })} required /></div>
        <div className="sm:col-span-2"><Label>Approved PDF Footer</Label><Textarea value={form.pdfFooterText} onChange={(e) => setForm({ ...form, pdfFooterText: e.target.value })} /></div>
        <div className="sm:col-span-2"><Button type="submit" size="sm">Save Company Settings</Button></div>
      </form>
    </CardContent></Card>
  </div>;
}
