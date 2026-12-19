"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { cn } from "@/lib/utils";

export type DropdownOption<T extends string | number> = {
  value: T;
  label: string;
  searchText?: string;
};

type DropdownSelectProps<T extends string | number> = {
  label: string;
  value: T | "";
  options: DropdownOption<T>[];
  onChange: (value: T | "") => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowClear?: boolean;
  className?: string;
};

const triggerClass =
  "flex w-full items-center justify-between gap-2 rounded-md border border-zinc-300 bg-white px-3 py-2 text-left text-sm text-zinc-900 shadow-sm transition-colors hover:border-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-200";

export function DropdownSelect<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = "Select…",
  searchable = false,
  searchPlaceholder = "Search…",
  allowClear = false,
  className,
}: DropdownSelectProps<T>) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter((o) => {
      const hay = `${o.label} ${o.searchText ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query, searchable]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (searchable) {
      const t = window.setTimeout(() => searchRef.current?.focus(), 0);
      return () => window.clearTimeout(t);
    }
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const pick = (next: T | "") => {
    onChange(next);
    setOpen(false);
  };

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
    }
    if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={rootRef} className={cn("grid gap-1 text-sm", className)}>
      <span className="font-medium text-zinc-800">{label}</span>
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          className={triggerClass}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={onTriggerKeyDown}
        >
          <span className={cn(!selected && "text-zinc-500")}>
            {selected?.label ?? placeholder}
          </span>
          <span className="text-zinc-400" aria-hidden>
            ▾
          </span>
        </button>

        {open ? (
          <div
            id={listId}
            role="listbox"
            className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-lg"
          >
          {searchable ? (
            <div className="border-b border-zinc-100 p-2">
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-200"
              />
            </div>
          ) : null}
          <ul className="max-h-56 overflow-y-auto py-1">
            {allowClear ? (
              <li>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === ""}
                  className="w-full px-3 py-2 text-left text-sm text-zinc-500 hover:bg-zinc-50"
                  onClick={() => pick("")}
                >
                  {placeholder}
                </button>
              </li>
            ) : null}
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-sm text-zinc-500">No matches</li>
            ) : (
              filtered.map((opt) => (
                <li key={String(opt.value)}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={opt.value === value}
                    className={cn(
                      "w-full px-3 py-2 text-left text-sm hover:bg-zinc-50",
                      opt.value === value
                        ? "bg-zinc-100 font-medium text-zinc-900"
                        : "text-zinc-800",
                    )}
                    onClick={() => pick(opt.value)}
                  >
                    {opt.label}
                  </button>
                </li>
              ))
            )}
          </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}