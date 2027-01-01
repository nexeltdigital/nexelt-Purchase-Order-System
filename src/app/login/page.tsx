"use client";

import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { ShieldCheck, LockKeyhole, FileCheck2, Calculator, AlertCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { ThemeSwitcher } from "@/components/theme-switcher";

const HIGHLIGHTS = [
  { icon: ShieldCheck, title: "Role-based access", detail: "Every action authorized server-side with an append-only audit trail." },
  { icon: FileCheck2, title: "Immutable issued records", detail: "Official numbers, snapshots and archived PDFs are preserved permanently." },
  { icon: Calculator, title: "Decimal-accurate totals", detail: "Server-side GST and invoice arithmetic with standardized PO layouts." },
];

const subscribe = () => () => {};
export default function LoginPage() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await signIn("credentials", { email, password, redirect: false });
      if (result?.error) {
        setError("Invalid email or password. Please try again.");
        return;
      }
      const target = new URL(params.get("callbackUrl") || "/", window.location.origin);
      window.location.assign(target.origin === window.location.origin ? target.href : "/");
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <div className="hidden w-[46%] max-w-[560px] flex-col justify-between bg-[#0F172A] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFFFFF]">
            <img src="/nexelt-icon.png" alt="Nexelt Digital Private Limited" className="h-9 w-auto object-contain" />
          </span>
          <div>
            <p className="text-base font-semibold tracking-tight">NEXELT</p>
            <p className="text-xs text-[#94A3B8]">Digital Private Limited</p>
          </div>
        </div>

        <div className="max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#60A5FA]">Purchase Order Management</p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight">One auditable workspace for every purchase order.</h2>
          <p className="mt-4 text-sm leading-6 text-[#94A3B8]">
            Create, submit, approve and archive vendor POs and internal reference documents with complete financial and revision integrity.
          </p>
          <div className="mt-10 space-y-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, detail }) => (
              <div key={title} className="flex gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#334155] bg-[#1E293B]/80 text-[#60A5FA]">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-[#94A3B8]">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <LockKeyhole className="h-3.5 w-3.5" /> Authorized personnel only · Asia/Kolkata · INR
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-end p-5 sm:p-7">
          <ThemeSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-10">
          <div className="w-full max-w-[400px]">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface">
                <img src="/nexelt-icon.png" alt="Nexelt Digital Private Limited" className="h-8 w-auto object-contain" />
              </span>
              <div>
                <p className="text-base font-semibold tracking-tight text-ink">NEXELT PO</p>
                <p className="text-xs text-muted">Nexelt Digital Private Limited</p>
              </div>
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand">Secure sign in</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">Sign in to your account</h1>
            <p className="mt-2 text-sm text-muted">Use your work credentials to access the PO workspace.</p>

            <form onSubmit={onSubmit} className="mt-8 space-y-5">
              <div>
                <Label htmlFor="email">Work email</Label>
                <Input id="email" disabled={!ready} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@nexeltdigital.com" className="h-11" />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input id="password" disabled={!ready} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password" className="h-11" />
              </div>
              {error && (
                <p className="flex items-center gap-2 rounded-lg border border-danger-border bg-danger-soft px-3 py-2.5 text-sm text-danger-ink" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0" />{error}
                </p>
              )}
              <Button type="submit" className="h-11 w-full" disabled={loading || !ready}>
                {loading ? "Signing in..." : "Sign in"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </Button>
            </form>

            <div className="mt-8 rounded-xl border border-line bg-surface p-4 card-shadow">
              <p className="text-xs font-medium text-ink-secondary">Use your assigned account to access purchase orders.</p>
              <p className="mt-1 text-xs text-muted">Contact your administrator if you need help signing in.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
