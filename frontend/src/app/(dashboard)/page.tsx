"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/console/page-header";
import { apiFetch } from "@/lib/api";
import { truckStatusLabel } from "@/lib/labels";

type Overview = {
  trucksByStatus: Record<string, number>;
  openDisruptions: number;
  activeShipments: number;
  freeCapacity: { chilled: number; frozen: number };
};

export default function OverviewPage() {
  const { data } = useQuery({
    queryKey: ["overview"],
    queryFn: async () => {
      const { data: body } = await apiFetch<Overview>("/overview");
      return body;
    },
  });

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Fleet health, capacity, and open operational work."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="Open disruptions" value={data?.openDisruptions ?? "—"} />
        <Card title="Active shipments" value={data?.activeShipments ?? "—"} />
        <Card
          title="Free chilled pallets"
          value={data?.freeCapacity.chilled ?? "—"}
        />
        <Card
          title="Free frozen pallets"
          value={data?.freeCapacity.frozen ?? "—"}
        />
      </div>
      <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-medium">Trucks by status</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(data?.trucksByStatus ?? {}).map(([status, count]) => (
            <li
              key={status}
              className="flex justify-between rounded-md border border-zinc-100 px-3 py-2 text-sm"
            >
              <span>{truckStatusLabel[status] ?? status}</span>
              <span className="font-medium">{count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Card({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-zinc-500">{title}</p>
      <p className="mt-1 text-2xl font-semibold text-zinc-900">{value}</p>
    </div>
  );
}