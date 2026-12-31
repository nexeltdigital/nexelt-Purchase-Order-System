"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable, Input, Label, Textarea } from "@/components/ui/primitives";

type Entity = "customers" | "vendors" | "products";

export function MastersManager({ entity, title, rows, canManage }: {
  entity: Entity; title: string; rows: Array<Record<string, unknown>>; canManage: boolean;
}) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  const fields: Record<Entity, string[]> = {
    customers: ["customerCode", "name", "gstin", "addressLine1", "addressLine2", "city", "state", "stateCode", "pinCode", "phone", "billingEmail", "apEmail", "domain", "tenantAccountId"],
    vendors: ["vendorCode", "name", "gstin", "addressLine1", "addressLine2", "addressLine3", "city", "state", "stateCode", "pinCode", "phone", "email", "defaultPaymentTerms"],
    products: ["sku", "name", "description", "servicePlatform", "defaultUnit", "defaultPurchaseRate", "defaultGstRate", "subscriptionType", "billingFrequency", "defaultCommitmentPeriod"],
  };

  function set(key: string, value: string) { setForm((p) => ({ ...p, [key]: value })); }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(form)) {
      if (v === "" || v == null) continue;
      payload[k] = ["stateCode", "pinCode", "defaultPurchaseRate", "defaultGstRate"].includes(k) ? v : v;
    }
    if (payload.defaultPurchaseRate === undefined && entity === "products") payload.defaultPurchaseRate = "0.00";
    if (payload.defaultGstRate === undefined && entity === "products") payload.defaultGstRate = "18.00";
    const res = await fetch(`/api/masters/${entity}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(data.error ? `${data.error}: ${JSON.stringify(data.issues ?? "")}` : "Could not create"); return; }
    setShow(false); setForm({}); router.refresh();
  }

  async function deactivate(id: string) {
    await fetch(`/api/masters/${entity}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "deactivate" }),
    });
    router.refresh();
  }

  return <div className="space-y-5">
    <div className="flex items-center justify-between">
      <div><h1 className="text-2xl font-semibold">{title}</h1><p className="text-sm text-slate-500">Master changes never alter historical issued PO snapshots or PDFs.</p></div>
      {canManage && <Button onClick={() => setShow((v) => !v)}><Plus className="h-4 w-4" /> Add {title.replace(/s$/, "")}</Button>}
    </div>

    {show && <Card><CardHeader><CardTitle>New {title.replace(/s$/, "")}</CardTitle></CardHeader><CardContent>
      {error && <p className="mb-3 rounded bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      <form onSubmit={create} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {fields[entity].map((f) => <div key={f} className={f === "description" || f === "addressLine1" ? "sm:col-span-2" : ""}>
          <Label>{f.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}</Label>
          {f === "description" ? <Textarea value={form[f] ?? ""} onChange={(e) => set(f, e.target.value)} />
            : <Input value={form[f] ?? ""} onChange={(e) => set(f, e.target.value)} required={["customerCode", "vendorCode", "sku", "name", "gstin", "addressLine1", "city", "state", "servicePlatform"].includes(f)} />}
        </div>)}
        <div className="flex items-end gap-2 sm:col-span-2"><Button type="submit" size="sm" disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setShow(false)}>Cancel</Button></div>
      </form>
    </CardContent></Card>}

    <Card><CardHeader><CardTitle>{title} ({rows.length})</CardTitle></CardHeader><CardContent className="p-0">
      <DataTable headers={["Code", "Name", "Details", "Status", ""]}>
        {rows.length === 0 ? <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No records yet.</td></tr>
          : rows.map((r) => (
            <tr key={String(r.id)}>
              <td className="px-4 py-3 font-mono text-xs">{String(r.customerCode ?? r.vendorCode ?? r.sku ?? "—")}</td>
              <td className="px-4 py-3 font-medium">{String(r.name ?? "—")}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{String(r.gstin ?? r.servicePlatform ?? "")} {String(r.city ?? "")} {String(r.stateCode ? `(${r.stateCode})` : "")}</td>
              <td className="px-4 py-3"><Badge tone={r.isActive === false ? "red" : "green"}>{r.isActive === false ? "Inactive" : "Active"}</Badge></td>
              <td className="px-4 py-3 text-right">{canManage && r.isActive !== false && <Button variant="ghost" size="sm" onClick={() => deactivate(String(r.id))}><Ban className="h-3.5 w-3.5 text-red-600" /> Deactivate</Button>}</td>
            </tr>
          ))}
      </DataTable>
    </CardContent></Card>
  </div>;
}
