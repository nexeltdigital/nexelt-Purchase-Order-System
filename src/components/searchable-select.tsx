"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption { value: string; label: string; sublabel?: string }

export function SearchableSelect({ options, value, onChange, placeholder = "Search...", className, disabled }: {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return options.filter((o) => `${o.label} ${o.sublabel ?? ""}`.toLowerCase().includes(q)).slice(0, 100);
  }, [options, query]);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(filtered.length - 1, i + 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
      if (e.key === "Enter" && filtered[active]) {
        e.preventDefault();
        onChange(filtered[active].value);
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, filtered, active, onChange]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setQuery("");
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface px-3 text-left text-sm text-ink transition-colors hover:border-muted-light focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={cn("truncate", !selected && "text-muted-light")}>{selected ? selected.label : placeholder}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-light" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-line bg-surface popover-shadow">
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <Search className="h-4 w-4 shrink-0 text-muted-light" />
            <input
              ref={inputRef}
              autoFocus
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listboxId}
              className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted-light"
              placeholder={placeholder}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            />
          </div>
          <div id={listboxId} role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <p className="px-3 py-3 text-xs text-muted">No matches found</p>
            ) : filtered.map((o, idx) => (
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                key={o.value}
                onMouseEnter={() => setActive(idx)}
                onClick={() => { onChange(o.value); setOpen(false); setQuery(""); }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors",
                  idx === active ? "bg-brand-soft" : "hover:bg-surface-subtle",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-ink">{o.label}</span>
                  {o.sublabel && <span className="block truncate text-xs text-muted">{o.sublabel}</span>}
                </span>
                {o.value === value && <Check className="h-4 w-4 shrink-0 text-brand" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
