"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/console/page-header";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { apiFetch } from "@/lib/api";
import { zoneLabel } from "@/lib/labels";

type Plan = {
  id: number;
  score: number;
  rationale: string;
  version: number;
  status: string;
  shipment: { externalId: string; zone: string };
  legs: { palletCount: number; toTruck: { code: string }; etaMinutes: number }[];
};

type CandidateRow = {
  truckCode: string;
  temperature: string | null;
  freeSlots: number;
  totalSlots: number;
  etaMinutes: number;
  ranking: number | null;
  status: string;
  explanation: string;
};

type Disruption = {
  id: number;
  status: string;
  executionStatus: string;
  rescueApprovalStatus: string;
  rescuePlans: Plan[];
  candidateTables?: Record<string, CandidateRow[]>;
};

export default function RescuePage() {
  const [actor, setActor] = useState("Manager A");

  const disruptionsQuery = useQuery({
    queryKey: ["disruptions"],
    queryFn: async () => (await apiFetch<Disruption[]>("/disruptions")).data,
  });

  const plans = useMemo(() => {
    return (disruptionsQuery.data ?? []).flatMap((d) =>
      d.rescuePlans
        .filter((p) => p.status === "PROPOSED")
        .map((p) => ({ ...p, disruption: d })),
    );
  }, [disruptionsQuery.data]);

  const rankingDisruptions = useMemo(
    () =>
      (disruptionsQuery.data ?? []).filter(
        (d) =>
          d.rescuePlans.some((p) => p.status === "PROPOSED") &&
          d.candidateTables &&
          Object.keys(d.candidateTables).length > 0,
      ),
    [disruptionsQuery.data],
  );

  const approveMutation = useMutation({
    mutationFn: (payload: {
      id: number;
      version: number;
      overrideRole?: "dispatcher" | "manager";
    }) =>
      apiFetch(`/rescue-plans/${payload.id}/approve`, {
        method: "POST",
        body: JSON.stringify({
          actorId: actor,
          version: payload.version,
          overrideRole: payload.overrideRole,
        }),
      }),
    onSuccess: (res) => {
      if (res.status >= 400) toast.error(JSON.stringify(res.data));
      else toast.success("Rescue updated");
      void disruptionsQuery.refetch();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (payload: { id: number; version: number }) =>
      apiFetch(`/rescue-plans/${payload.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ actorId: actor, version: payload.version }),
      }),
    onSuccess: () => void disruptionsQuery.refetch(),
  });

  return (
    <div>
      <PageHeader
        title="Rescue Planning"
        description="Deterministic ranking with explicit approve, reject, and override actions."
      />
      <div className="mb-4 w-48">
        <DropdownSelect
          label="Actor"
          value={actor}
          options={[
            { value: "Manager A", label: "Manager A" },
            { value: "Manager B", label: "Manager B" },
            { value: "Dispatcher 1", label: "Dispatcher 1" },
          ]}
          onChange={(v) => v && setActor(String(v))}
        />
      </div>

      {rankingDisruptions.map((d) =>
        Object.entries(d.candidateTables ?? {}).map(([shipmentId, rows]) => (
          <section
            key={`${d.id}-${shipmentId}`}
            className="mb-6 overflow-x-auto rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
          >
            <h2 className="mb-2 text-lg font-medium">
              Ranking — disruption #{d.id}, shipment {shipmentId}
            </h2>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-zinc-500">
                  <th className="p-2">Candidate</th>
                  <th className="p-2">Temperature</th>
                  <th className="p-2">Free / total</th>
                  <th className="p-2">ETA (min)</th>
                  <th className="p-2">Rank</th>
                  <th className="p-2">Explanation</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.truckCode} className="border-t border-zinc-100">
                    <td className="p-2 font-medium">{r.truckCode}</td>
                    <td className="p-2">
                      {r.temperature ? zoneLabel[r.temperature] : "—"}
                    </td>
                    <td className="p-2">
                      {r.freeSlots}/{r.totalSlots}
                    </td>
                    <td className="p-2">{r.etaMinutes}</td>
                    <td className="p-2">
                      {r.ranking ?? (r.status === "rejected" ? "rejected" : "—")}
                    </td>
                    <td className="p-2 text-zinc-600">{r.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )),
      )}

      {plans.length === 0 ? (
        <p className="text-sm text-zinc-500">No proposed rescue plans.</p>
      ) : (
        <ul className="space-y-4">
          {plans.map((plan) => (
            <li
              key={plan.id}
              className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-medium">
                  Plan #{plan.id} — {plan.shipment.externalId} (
                  {zoneLabel[plan.shipment.zone]})
                </span>
                <span className="text-sm text-zinc-500">
                  score {plan.score.toFixed(1)} · v{plan.version} · disruption{" "}
                  {plan.disruption.executionStatus}
                </span>
              </div>
              <p className="mt-1 text-sm text-zinc-600">{plan.rationale}</p>
              <ul className="mt-2 list-inside list-disc text-sm">
                {plan.legs.map((leg, i) => (
                  <li key={i}>
                    {leg.palletCount} pallets → {leg.toTruck.code} ({leg.etaMinutes}{" "}
                    min)
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn
                  label="Approve rescue"
                  onClick={() =>
                    approveMutation.mutate({ id: plan.id, version: plan.version })
                  }
                />
                <Btn
                  label="Reject rescue"
                  onClick={() =>
                    rejectMutation.mutate({ id: plan.id, version: plan.version })
                  }
                />
                <Btn
                  label="Dispatcher override"
                  onClick={() =>
                    approveMutation.mutate({
                      id: plan.id,
                      version: plan.version,
                      overrideRole: "dispatcher",
                    })
                  }
                />
                <Btn
                  label="Manager override"
                  onClick={() =>
                    approveMutation.mutate({
                      id: plan.id,
                      version: plan.version,
                      overrideRole: "manager",
                    })
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Btn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-50"
    >
      {label}
    </button>
  );
}