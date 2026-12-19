"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/console/page-header";
import { apiFetch } from "@/lib/api";

type HubCap = {
  code: string;
  name: string;
  lat: number;
  lng: number;
  truckCount: number;
  chilled: { free: number; total: number };
  frozen: { free: number; total: number };
};

export default function HubsPage() {
  const { data } = useQuery({
    queryKey: ["hubs-capacity"],
    queryFn: async () => (await apiFetch<HubCap[]>("/hubs/capacity")).data,
  });

  return (
    <div>
      <PageHeader
        title="Hubs & Capacity"
        description="Regional hub locations and aggregated cold-chain slot availability."
      />
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="p-3">Hub</th>
              <th className="p-3">Coordinates</th>
              <th className="p-3">Trucks (origin)</th>
              <th className="p-3">Chilled 2–8°C</th>
              <th className="p-3">Frozen −20°C</th>
            </tr>
          </thead>
          <tbody>
            {data?.map((h) => (
              <tr key={h.code} className="border-t border-zinc-100">
                <td className="p-3 font-medium">
                  {h.code} — {h.name}
                </td>
                <td className="p-3 font-mono text-xs">
                  {h.lat.toFixed(3)}, {h.lng.toFixed(3)}
                </td>
                <td className="p-3">{h.truckCount}</td>
                <td className="p-3">
                  {h.chilled.free} / {h.chilled.total} free
                </td>
                <td className="p-3">
                  {h.frozen.free} / {h.frozen.total} free
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}