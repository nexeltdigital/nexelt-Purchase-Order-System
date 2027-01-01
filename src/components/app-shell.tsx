"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  LayoutDashboard, FileText, PlusCircle, ListChecks, Link2, ClipboardCheck, Ban,
  Building2, Truck, Package, BarChart3, Users, Settings, Hash, ScrollText, DatabaseBackup, HeartPulse,
  LogOut, Menu, X, ChevronRight, ChevronDown, ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ThemeSwitcher } from "@/components/theme-switcher";

async function logout() {
  try {
    await signOut({ redirect: false, redirectTo: "/login" });
    window.location.assign("/login");
  } catch {
    window.alert("Unable to confirm sign out. Check your connection and try again.");
  }
}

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

const ALL_ITEMS = NAV.flatMap((g) => g.items);

function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function AppShell({ user, children }: { user: { name: string; email: string; roles: string[] }; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isAdmin = user.roles.includes("MASTER_ADMIN");
  const canStaff = isAdmin || user.roles.includes("PO_STAFF");
  const visible = (item: NavItem) => (!item.adminOnly || isAdmin) && (!item.staffOrAdmin || canStaff);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const crumbs = (() => {
    const exact = ALL_ITEMS.find((i) => visible(i) && i.href === pathname);
    if (exact) return [{ label: "Home", href: "/" }, ...(exact.href === "/" ? [] : [{ label: exact.label, href: exact.href }])];
    const parent = ALL_ITEMS.filter((i) => visible(i) && i.href !== "/" && pathname.startsWith(i.href + "/"))
      .sort((a, b) => b.href.length - a.href.length)[0];
    const tail = pathname.split("/").filter(Boolean).pop() ?? "";
    const label = parent ? parent.label : tail.replace(/-/g, " ");
    const isDetail = /^[0-9a-f]{8}-/i.test(tail);
    return [
      { label: "Home", href: "/" },
      ...(parent ? [{ label: parent.label, href: parent.href }] : []),
      { label: isDetail ? "Details" : label.replace(/\b\w/g, (c) => c.toUpperCase()), href: pathname },
    ];
  })();
  const title = crumbs[crumbs.length - 1]?.label ?? "Dashboard";

  const sidebar = (
    <>
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5">
        <Link href="/" className="flex min-w-0 items-center gap-3" aria-label="Nexelt PO home">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface">
            <img src="/nexelt-icon.png" alt="Nexelt Digital Private Limited" className="h-7 w-auto object-contain" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold tracking-tight text-ink">NEXELT PO</span>
            <span className="block truncate text-[11px] text-muted">Purchase Order System</span>
          </span>
        </Link>
        <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-surface-subtle hover:text-ink lg:hidden" aria-label="Close navigation">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {NAV.map((group, idx) => {
          const items = group.items.filter(visible);
          if (items.length === 0) return null;
          return (
            <div key={idx}>
              {group.title && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted-light">{group.title}</p>}
              <div className="divide-y divide-line/60">
                {items.map((item) => {
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href + "/"));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-brand-soft text-brand-ink"
                          : "text-ink-tertiary hover:bg-surface-subtle hover:text-ink",
                      )}
                    >
                      <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-brand" : "text-muted-light")} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-line p-4">
        <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-subtle/60 p-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-xs font-semibold text-brand-ink">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{user.name}</p>
            <p className="truncate text-[11px] text-muted">{user.roles.join(", ") || "User"}</p>
          </div>
          <button onClick={() => logout()} className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-danger" title="Sign out" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full",
      )}>
        {sidebar}
      </aside>

      {open && <button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-black/40 lg:hidden" />}

      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-muted hover:bg-surface-subtle hover:text-ink lg:hidden" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs text-muted sm:flex">
                {crumbs.map((c, i) => (
                  <span key={`${c.href}-${i}`} className="flex min-w-0 items-center gap-1.5">
                    {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-light" />}
                    {i < crumbs.length - 1 ? (
                      <Link href={c.href} className="truncate hover:text-ink">{c.label}</Link>
                    ) : (
                      <span className="truncate font-medium text-ink-secondary">{c.label}</span>
                    )}
                  </span>
                ))}
              </nav>
              <h2 className="truncate text-sm font-semibold text-ink sm:hidden">{title}</h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-success-border bg-success-soft px-2.5 py-1 text-[11px] font-medium text-success-ink xl:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" /> Secure workspace
            </span>
            <ThemeSwitcher />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="flex items-center gap-2 rounded-lg border border-line bg-surface py-1 pl-1 pr-2 text-left transition-colors hover:bg-surface-subtle" aria-label="Account menu">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-soft text-[11px] font-semibold text-brand-ink">{initials(user.name)}</span>
                  <span className="hidden max-w-[140px] truncate text-xs font-medium text-ink md:inline">{user.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-60 rounded-xl border border-line bg-surface p-1.5 popover-shadow">
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="truncate text-xs font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-[11px] text-muted">{user.email}</p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-brand-ink">{user.roles.join(", ") || "User"}</p>
                  </div>
                  <DropdownMenu.Item asChild>
                    <button onClick={() => logout()} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-danger-ink outline-none hover:bg-danger-soft">
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
