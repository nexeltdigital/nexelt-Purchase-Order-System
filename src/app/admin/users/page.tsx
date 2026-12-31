"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable, Input, Label, Select } from "@/components/ui/primitives";

interface UserRow { id: string; email: string; name: string; isActive: boolean; twoFactorEnabled: boolean; lastLoginAt: string | null; roles: Array<{ role: { code: string } }> }

export default function AdminUsersPage() {
  const [items, setItems] = useState<UserRow[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ email: "", name: "", password: "", role: "PO_STAFF" });
  const load = () => fetch("/api/admin/users").then((r) => r.json()).then((d) => setItems(d.items ?? []));
  useEffect(() => { load().catch(() => setError("Unable to load users")); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const res = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, mustChangePassword: true }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { setError(d.error ?? "Could not create user"); return; }
    setForm({ email: "", name: "", password: "", role: "PO_STAFF" }); load();
  }

  async function toggle(id: string, isActive: boolean) {
    const res = await fetch("/api/admin/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, isActive: !isActive }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) setError(d.error ?? "Could not update user");
    else load();
  }

  return <div className="space-y-5">
    <h1 className="text-2xl font-semibold">Users & Roles</h1>
    {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    <Card><CardHeader><CardTitle>Create User</CardTitle></CardHeader><CardContent>
      <form onSubmit={create} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div><Label>Full name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><Label>Work email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><Label>Password (12+ chars)</Label><Input type="password" required minLength={12} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
        <div><Label>Role</Label><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="MASTER_ADMIN">Master Admin</option><option value="PO_STAFF">PO Staff</option><option value="VIEWER">Viewer</option>
        </Select></div>
        <div className="flex items-end"><Button type="submit" size="sm">Create User</Button></div>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Users ({items.length})</CardTitle></CardHeader><CardContent className="p-0">
      <DataTable headers={["Name", "Email", "Roles", "2FA", "Last Login", "Status", ""]}>
        {items.map((u) => <tr key={u.id}>
          <td className="px-4 py-3">{u.name}</td><td className="px-4 py-3 text-xs">{u.email}</td>
          <td className="px-4 py-3 text-xs">{u.roles.map((r) => r.role.code).join(", ")}</td>
          <td className="px-4 py-3"><Badge tone={u.twoFactorEnabled ? "green" : "amber"}>{u.twoFactorEnabled ? "Enabled" : "Off"}</Badge></td>
          <td className="px-4 py-3 text-xs text-slate-500">{u.lastLoginAt ? u.lastLoginAt.slice(0, 16).replace("T", " ") : "—"}</td>
          <td className="px-4 py-3"><Badge tone={u.isActive ? "green" : "red"}>{u.isActive ? "Active" : "Inactive"}</Badge></td>
          <td className="px-4 py-3 text-right"><Button size="sm" variant="outline" onClick={() => toggle(u.id, u.isActive)}>{u.isActive ? "Deactivate" : "Activate"}</Button></td>
        </tr>)}
      </DataTable>
    </CardContent></Card>
  </div>;
}
