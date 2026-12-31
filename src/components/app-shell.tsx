"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard, FileText, PlusCircle, ListChecks, Link2, ClipboardCheck, Ban,
  Building2, Truck, Package, BarChart3, Users, Settings, Hash, ScrollText, DatabaseBackup, HeartPulse,
  LogOut, Menu, X,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface NavItem { label: string; href: string; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean; staffOrAdmin?: boolean }
const NAV: Array<{ title?: string; items: NavItem[] }> = [
  { items: [{ label: "Dashboard", href: "/", icon: LayoutDashboard }] },
  {
    title: "Purchase Orders",
    items: [
      { label: "All Purchase Orders", href: "/purchase-orders", icon: FileText },
      { label: "Create Purchase Order", href: "/purchase-orders/new", icon: PlusCircle, staffOrAdmin: true },
      { label: "Internal Customer POs", href: "/internal-po", icon: ListChecks },
      { label: "Original Customer PO References", href: "/original-po", icon: Link2 },
      { label: "Pending Approvals", href: "/pending-approvals", icon: ClipboardCheck },
      { label: "Cancelled POs", href: "/cancelled", icon: Ban },
    ],
  },
  {
    title: "Masters",
    items: [
      { label: "Customers", href: "/masters/customers", icon: Building2 },
      { label: "Vendors / Distributors", href: "/masters/vendors", icon: Truck },
      { label: "Products / SKU", href: "/masters/products", icon: Package },
    ],
  },
  { items: [{ label: "Reports", href: "/reports", icon: BarChart3 }] },
  {
    title: "Administration",
    items: [
      { label: "Users", href: "/admin/users", icon: Users, adminOnly: true },
      { label: "Company Settings", href: "/admin/company", icon: Settings, adminOnly: true },
      { label: "PO Numbering", href: "/admin/numbering", icon: Hash, adminOnly: true },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: ScrollText, adminOnly: true },
      { label: "Backup & Recovery", href: "/admin/backup", icon: DatabaseBackup, adminOnly: true },
      { label: "System Health", href: "/admin/system-health", icon: HeartPulse, adminOnly: true },
    ],
  },
];

export function AppShell({ user, children }: { user: { name: string; email: string; roles: string[] }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isAdmin = user.roles.includes("MASTER_ADMIN");
  const canStaff = isAdmin || user.roles.includes("PO_STAFF");

  return (
    <div className="min-h-screen">
      <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-blue-700">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-700 text-sm font-bold text-white">N</span>
            <span className="text-sm">NEXELT PO</span>
          </Link>
          <button onClick={() => setOpen(false)} className="lg:hidden" aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {NAV.map((group, idx) => (
            <div key={idx}>
              {group.title && <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.title}</p>}
              <div className="space-y-0.5">
                {group.items.filter((i) => (!i.adminOnly || isAdmin) && (!i.staffOrAdmin || canStaff)).map((item) => {
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                  return (
                    <Link key={item.href} href={item.href} onClick={() => setOpen(false)}
                      className={cn("flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors", active ? "bg-blue-50 font-medium text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <p className="truncate font-medium text-slate-800">{user.name}</p>
          <p className="truncate">{user.email}</p>
          <p className="mt-1 text-[11px] uppercase tracking-wide text-blue-700">{user.roles.join(", ")}</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur">
          <div className="flex items-center gap-3">
            <button onClick={() => setOpen(true)} className="lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <span className="text-sm font-semibold text-slate-800">Nexelt Digital Private Limited</span>
            <span className="hidden rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500 sm:inline">Asia/Kolkata · INR</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => signOut({ callbackUrl: "/login" })}>
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </header>
        <main className="mx-auto max-w-[1440px] p-5 sm:p-7">{children}</main>
      </div>
    </div>
  );
}
