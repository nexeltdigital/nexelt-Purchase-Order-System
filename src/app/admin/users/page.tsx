"use client";

import { useRef, useEffect, useState } from "react";
import { AlertCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, DataTable, Input, Label, PageHeader, Select } from "@/components/ui/primitives";

interface UserRow { id: string; email: string; name: string; isActive: boolean; lastLoginAt: string | null; roles: Array<{ role: { code: string } }> }

export default function AdminUsersPage() {
  const busyRef = useRef(false);
  const [items, setItems] = useState<UserRow[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ email: "", name: "", password: "", role: "PO_STAFF" });
  const load = () => fetch("/api/admin/users").then((r) => r.json()).then((d) => setItems(d.items ?? []));
  useEffect(() => { load().catch(() => setError("Unable to load users")); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setError("");
    const res = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, mustChangePassword: true }) });
    const d = await res.json().catch(() => ({}));
    busyRef.current = false;
    if (!res.ok) { setError(d.error ?? "Could not create user"); return; }
    setForm({ email: "", name: "", password: "", role: "PO_STAFF" }); load();
  }

  async function toggle(id: string, isActive: boolean) {
    const res = await fetch("/api/admin/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, isActive: !isActive }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) setError(d.error ?? "Could not update user");
    else load();
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Users & Roles" description="Manage workspace access. Server-side RBAC enforces permissions on every route." />
      {error && <Alert tone="red"><AlertCircle className="h-4 w-4 shrink-0" />{error}</Alert>}
      <Card>
        <CardHeader><CardTitle>Create User</CardTitle><UserPlus className="h-4 w-4 text-muted-light" /></CardHeader>
        <CardContent>
          <form onSubmit={create} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div><Label htmlFor="user-name">Full name</Label><Input id="user-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label htmlFor="user-email">Work email</Label><Input id="user-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label htmlFor="user-password">Password (12+ chars)</Label><Input id="user-password" type="password" required minLength={12} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <div><Label htmlFor="user-role">Role</Label>
              <Select id="user-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="MASTER_ADMIN">Master Admin</option><option value="PO_STAFF">PO Staff</option><option value="VIEWER">Viewer</option>
              </Select></div>
            <div className="flex items-end"><Button type="submit" size="sm">Create User</Button></div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Users <span className="text-xs font-normal text-muted">({items.length})</span></CardTitle></CardHeader>
        <CardContent className="p-0">
          <DataTable headers={["Name", "Email", "Roles", "Last Login", "Status", ""]}>
            {items.map((u) => (
              <tr key={u.id} className="hover:bg-surface-hover">
                <td className="px-4 py-3 font-medium text-ink">{u.name}</td>
                <td className="px-4 py-3 text-xs text-ink-secondary">{u.email}</td>
                <td className="px-4 py-3 text-xs text-muted">{u.roles.map((r) => r.role.code).join(", ")}</td>
                <td className="px-4 py-3 text-xs tabular-nums text-muted">{u.lastLoginAt ? u.lastLoginAt.slice(0, 16).replace("T", " ") : "—"}</td>
                <td className="px-4 py-3"><Badge tone={u.isActive ? "green" : "red"}>{u.isActive ? "Active" : "Inactive"}</Badge></td>
                <td className="px-4 py-3 text-right"><Button size="sm" variant="outline" onClick={() => toggle(u.id, u.isActive)}>{u.isActive ? "Deactivate" : "Activate"}</Button></td>
              </tr>
            ))}
          </DataTable>
        </CardContent>
      </Card>
    </div>
  );
}
