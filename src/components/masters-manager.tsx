"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Ban, AlertCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, DataTable, Input, Label, PageHeader, Textarea } from "@/components/ui/primitives";

type Entity = "customers" | "vendors" | "products";

export function MastersManager({ entity, title, rows, canManage }: {
  entity: Entity; title: string; rows: Array<Record<string, unknown>>; canManage: boolean;
}) {
  const router = useRouter();
  const busyRef = useRef(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  const fields: Record<Entity, string[]> = {
    customers: ["name", "gstin", "addressLine1", "addressLine2", "city", "state", "pinCode", "phone", "billingEmail", "domain", "tenantAccountId"],
    vendors: ["name", "gstin", "addressLine1", "addressLine2", "addressLine3", "city", "state", "stateCode", "pinCode", "phone", "email", "defaultPaymentTerms"],
    products: ["sku", "name", "description", "servicePlatform", "defaultUnit", "defaultPurchaseRate", "defaultGstRate", "subscriptionType", "billingFrequency", "defaultCommitmentPeriod"],
  };

  const requiredFields: Record<Entity, string[]> = {
    customers: ["name", "addressLine1", "city", "state"],
    vendors: ["name", "gstin", "addressLine1", "city", "state", "stateCode"],
    products: ["sku", "name", "servicePlatform"],
  };

  function set(key: string, value: string) { setForm((p) => ({ ...p, [key]: value })); }
  function label(f: string) {
    if (f === "gstin") return "GSTIN";
    if (f === "sku") return "SKU";
    return f.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true); setError("");
    const payload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(form)) {
      if (v === "" || v == null) continue;
      payload[k] = v;
    }
    if (payload.defaultPurchaseRate === undefined && entity === "products") payload.defaultPurchaseRate = "0.00";
    if (payload.defaultGstRate === undefined && entity === "products") payload.defaultGstRate = "18.00";
    const res = await fetch(`/api/masters/${entity}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    busyRef.current = false;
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

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description="Master changes never alter historical issued PO snapshots or PDFs."
        actions={canManage ? <Button onClick={() => setShow((v) => !v)}><Plus className="h-4 w-4" /> Add {title.replace(/s$/, "")}</Button> : undefined}
      />

      {show && (
        <Card>
          <CardHeader><CardTitle>New {title.replace(/s$/, "")}</CardTitle></CardHeader>
          <CardContent>
            {error && <Alert tone="red" className="mb-4"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}
            <form onSubmit={create} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {fields[entity].map((f) => (
                <div key={f} className={f === "description" || f === "addressLine1" ? "sm:col-span-2" : ""}>
                  <Label htmlFor={`master-${f}`} required={requiredFields[entity].includes(f)}>{label(f)}</Label>
                  {f === "description"
                    ? <Textarea id={`master-${f}`} value={form[f] ?? ""} onChange={(e) => set(f, e.target.value)} />
                    : <Input id={`master-${f}`} value={form[f] ?? ""} onChange={(e) => set(f, e.target.value)} required={requiredFields[entity].includes(f)} />}
                </div>
              ))}
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving..." : "Save"}</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setShow(false)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Alert tone="blue"><ShieldCheck className="h-4 w-4 shrink-0" />Deactivating a master record preserves all existing purchase orders and issued documents.</Alert>

      <Card>
        <CardHeader><CardTitle>{title} <span className="text-xs font-normal text-muted">({rows.length})</span></CardTitle></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Code", "Name", "Details", "Status", ""]}>
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-muted">No records yet.</td></tr>
            ) : rows.map((r) => (
              <tr key={String(r.id)} className="hover:bg-surface-hover">
                <td className="px-4 py-3 font-mono text-xs text-brand-ink">{String(r.customerCode ?? r.vendorCode ?? r.sku ?? "—")}</td>
                <td className="px-4 py-3 font-medium text-ink">{String(r.name ?? "—")}</td>
                <td className="px-4 py-3 text-xs text-muted">{String(r.gstin ?? r.servicePlatform ?? "")} {String(r.city ?? "")} {String(r.stateCode ? `(${r.stateCode})` : "")}</td>
                <td className="px-4 py-3"><Badge tone={r.isActive === false ? "red" : "green"}>{r.isActive === false ? "Inactive" : "Active"}</Badge></td>
                <td className="px-4 py-3 text-right">
                  {canManage && r.isActive !== false && (
                    <Button variant="ghost" size="sm" onClick={() => deactivate(String(r.id))}>
                      <Ban className="h-3.5 w-3.5 text-danger" /> Deactivate
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}
