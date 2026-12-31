"use client";

import { useMemo, useState } from "react";
import { Search, Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption { value: string; label: string; sublabel?: string }

export function SearchableSelect({ options, value, onChange, placeholder = "Search...", className }: {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return options.filter((o) => `${o.label} ${o.sublabel ?? ""}`.toLowerCase().includes(q)).slice(0, 100);
  }, [options, query]);
  const selected = options.find((o) => o.value === value);

  return (
    <div className={cn("relative", className)}>
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex h-9 w-full items-center justify-between rounded-md border border-slate-300 bg-white px-3 text-left text-sm focus:ring-2 focus:ring-blue-600">
        <span className={cn("truncate", !selected && "text-slate-400")}>{selected ? selected.label : placeholder}</span>
        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input autoFocus className="w-full text-sm outline-none" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? <p className="px-3 py-2 text-xs text-slate-500">No matches found</p> : filtered.map((o) => (
              <button type="button" key={o.value} onClick={() => { onChange(o.value); setOpen(false); setQuery(""); }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-blue-50">
                <span className="min-w-0">
                  <span className="block truncate text-slate-900">{o.label}</span>
                  {o.sublabel && <span className="block truncate text-xs text-slate-500">{o.sublabel}</span>}
                </span>
                {o.value === value && <Check className="h-4 w-4 shrink-0 text-blue-700" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
