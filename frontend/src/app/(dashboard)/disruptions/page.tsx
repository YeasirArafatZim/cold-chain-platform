"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/console/page-header";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { apiFetch } from "@/lib/api";
import { disruptionKindLabel, zoneLabel } from "@/lib/labels";

type Truck = {
  id: number;
  code: string;
  status: string;
  registrationNumber: string;
  originHub: { code: string };
  destinationHub: { code: string };
};

type Disruption = {
  id: number;
  kind: string;
  status: string;
  rescueApprovalStatus: string;
  executionStatus: string;
  truck: { code: string; registrationNumber: string };
  affectedShipments: {
    externalId: string;
    zone: string;
    palletsOnTruck: number;
    temperatureRisk: string;
    cargoType: string;
  }[];
  candidateTables: Record<
    string,
    {
      truckCode: string;
      temperature: string | null;
      freeSlots: number;
      totalSlots: number;
      etaMinutes: number;
      ranking: number | null;
      status: string;
      explanation: string;
    }[]
  >;
  rescuePlans: unknown[];
};

export default function DisruptionsPage() {
  const [truckId, setTruckId] = useState<number | "">("");
  const [kind, setKind] = useState<string>("COOLING_FAILURE");
  const [selected, setSelected] = useState<Disruption | null>(null);

  const fleetQuery = useQuery({
    queryKey: ["fleet"],
    queryFn: async () => (await apiFetch<Truck[]>("/trucks")).data,
  });

  const disruptionsQuery = useQuery({
    queryKey: ["disruptions"],
    queryFn: async () => (await apiFetch<Disruption[]>("/disruptions")).data,
  });

  const truckOptions = useMemo(
    () =>
      (fleetQuery.data ?? [])
        .filter((t) => t.status === "AVAILABLE" || t.status === "IN_TRANSIT")
        .map((t) => ({
          value: t.id,
          label: `${t.code} · ${t.originHub.code} → ${t.destinationHub.code}`,
          searchText: `${t.code} ${t.registrationNumber} ${t.originHub.code} ${t.destinationHub.code}`,
        })),
    [fleetQuery.data],
  );

  const injectMutation = useMutation({
    mutationFn: async () =>
      apiFetch("/disruptions", {
        method: "POST",
        idempotencyKey: `disrupt-${truckId}-${Date.now()}`,
        body: JSON.stringify({ truckId: Number(truckId), kind }),
      }),
    onSuccess: (res) => {
      if (res.status === 201) {
        setSelected(res.data as Disruption);
        toast.success("Disruption injected");
      }
      void disruptionsQuery.refetch();
    },
  });

  const latest = selected ?? disruptionsQuery.data?.[0];

  return (
    <div>
      <PageHeader
        title="Disruptions"
        description="Inject failures and review affected cargo and replacement candidates."
      />
      <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-medium">Disruption desk</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <DropdownSelect
            label="Active truck"
            value={truckId}
            onChange={(v) => setTruckId(v === "" ? "" : Number(v))}
            options={truckOptions}
            searchable
            searchPlaceholder="Search truck or route…"
            allowClear
            placeholder="Select truck…"
          />
          <DropdownSelect
            label="Disruption type"
            value={kind}
            options={Object.entries(disruptionKindLabel).map(([value, label]) => ({
              value,
              label,
            }))}
            onChange={(v) => v && setKind(String(v))}
          />
          <div className="flex items-end">
            <button
              type="button"
              disabled={!truckId}
              onClick={() => void injectMutation.mutate()}
              className="w-full rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50"
            >
              Inject disruption
            </button>
          </div>
        </div>
      </section>

      {latest ? (
        <div className="space-y-6">
          <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
            <h2 className="text-lg font-medium">
              Disruption #{latest.id} — {disruptionKindLabel[latest.kind]}
            </h2>
            <p className="text-sm text-zinc-600">
              Truck {latest.truck.code} ({latest.truck.registrationNumber}) · Rescue approval:{" "}
              {latest.rescueApprovalStatus} · Execution: {latest.executionStatus}
            </p>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
            <h3 className="mb-2 font-medium">Affected shipments</h3>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500">
                  <th className="p-2">Shipment</th>
                  <th className="p-2">Temperature</th>
                  <th className="p-2">Pallets</th>
                  <th className="p-2">Risk</th>
                </tr>
              </thead>
              <tbody>
                {latest.affectedShipments.map((s) => (
                  <tr key={s.externalId} className="border-t border-zinc-100">
                    <td className="p-2">{s.externalId}</td>
                    <td className="p-2">{zoneLabel[s.zone]}</td>
                    <td className="p-2">{s.palletsOnTruck}</td>
                    <td className="p-2">{s.temperatureRisk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {Object.entries(latest.candidateTables ?? {}).map(([shipmentId, rows]) => (
            <section key={shipmentId} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
              <h3 className="mb-2 font-medium">
                Rescue candidates (shipment {shipmentId})
              </h3>
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-zinc-500">
                    <th className="p-2">Candidate</th>
                    <th className="p-2">Temperature</th>
                    <th className="p-2">Capacity</th>
                    <th className="p-2">ETA</th>
                    <th className="p-2">Ranking</th>
                    <th className="p-2">Explanation</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.truckCode} className="border-t border-zinc-100">
                      <td className="p-2">{r.truckCode}</td>
                      <td className="p-2">
                        {r.temperature ? zoneLabel[r.temperature] : "—"}
                      </td>
                      <td className="p-2">
                        {r.freeSlots}/{r.totalSlots}
                      </td>
                      <td className="p-2">{r.etaMinutes} min</td>
                      <td className="p-2">
                        {r.ranking ?? (r.status === "rejected" ? "rejected" : "—")}
                      </td>
                      <td className="p-2 text-zinc-600">{r.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-500">No disruptions yet.</p>
      )}
    </div>
  );
}