"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardContent, CardHeader, CardTitle, Input, Label, PageHeader, Textarea } from "@/components/ui/primitives";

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

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Company Settings" description="Company master details used for newly issued PO documents." />
      {error && <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}
      {message && <Alert tone="green"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</Alert>}
      <Card>
        <CardHeader><CardTitle>Company Master & PDF Footer</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {["name", "city", "state", "stateCode", "pinCode", "country", "phone", "gstin", "defaultCurrency", "defaultPaymentTerms"].map((k) => (
              <div key={k}>
                <Label htmlFor={`company-${k}`}>{k.replace(/([A-Z])/g, " $1")}</Label>
                <Input id={`company-${k}`} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required />
              </div>
            ))}
            <div className="sm:col-span-2"><Label htmlFor="company-address">Address Lines (one per line)</Label><Textarea id="company-address" value={form.addressLines} onChange={(e) => setForm({ ...form, addressLines: e.target.value })} required /></div>
            <div className="sm:col-span-2"><Label htmlFor="company-footer">Approved PDF Footer</Label><Textarea id="company-footer" value={form.pdfFooterText} onChange={(e) => setForm({ ...form, pdfFooterText: e.target.value })} /></div>
            <div className="sm:col-span-2"><Button type="submit" size="sm">Save Company Settings</Button></div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
