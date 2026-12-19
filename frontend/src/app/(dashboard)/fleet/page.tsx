"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/console/page-header";
import { apiFetch } from "@/lib/api";
import { truckStatusLabel, zoneLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Truck = {
  id: number;
  code: string;
  registrationNumber: string;
  locationLabel: string;
  status: string;
  etaMinutes: number;
  utilizationPercent: number;
  cargoUtilization: string;
  originHub: { code: string };
  destinationHub: { code: string };
  zones: {
    zone: string;
    freeSlots: number;
    totalSlots: number;
  }[];
};

export default function FleetPage() {
  const { data } = useQuery({
    queryKey: ["fleet"],
    queryFn: async () => {
      const { data: trucks } = await apiFetch<Truck[]>("/trucks");
      return trucks;
    },
  });

  return (
    <div>
      <PageHeader
        title="Fleet Management"
        description="Live truck capacity, temperature zones, and operational status."
      />
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="p-3">Truck ID</th>
              <th className="p-3">Registration</th>
              <th className="p-3">Current location</th>
              <th className="p-3">Destination</th>
              <th className="p-3">Capacity (free/total)</th>
              <th className="p-3">Temperature zones</th>
              <th className="p-3">Utilization</th>
              <th className="p-3">Status</th>
              <th className="p-3">ETA (min)</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((t) => (
              <tr key={t.id} className="border-t border-zinc-100">
                <td className="p-3 font-mono">{t.code}</td>
                <td className="p-3">{t.registrationNumber}</td>
                <td className="p-3">{t.locationLabel}</td>
                <td className="p-3">{t.destinationHub.code}</td>
                <td className="p-3">
                  {t.zones.map((z) => (
                    <div key={z.zone}>
                      {z.freeSlots}/{z.totalSlots}
                    </div>
                  ))}
                </td>
                <td className="p-3">
                  {t.zones.map((z) => (
                    <span key={z.zone} className="mr-2 text-xs">
                      {zoneLabel[z.zone]}
                    </span>
                  ))}
                </td>
                <td className="p-3">
                  {t.utilizationPercent}% ({t.cargoUtilization})
                </td>
                <td className="p-3">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs",
                      t.status === "AVAILABLE" || t.status === "IN_TRANSIT"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900",
                    )}
                  >
                    {truckStatusLabel[t.status] ?? t.status}
                  </span>
                </td>
                <td className="p-3">{t.etaMinutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}