"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Overview" },
  { href: "/fleet", label: "Fleet Management" },
  { href: "/bookings", label: "Bookings & Shipments" },
  { href: "/hubs", label: "Hubs & Capacity" },
  { href: "/disruptions", label: "Disruptions" },
  { href: "/rescue", label: "Rescue Planning" },
  { href: "/audit", label: "Audit Logs" },
  { href: "/simulation", label: "Simulation Center" },
];

export function ConsoleSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-zinc-200 bg-white">
      <div className="border-b border-zinc-100 px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Cold-Chain Ops
        </p>
        <p className="text-sm font-medium text-zinc-900">Operations Console</p>
      </div>
      <nav className="flex flex-col gap-0.5 p-2">
        {links.map((link) => {
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-zinc-900 font-medium text-white"
                  : "text-zinc-700 hover:bg-zinc-100",
              )}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}