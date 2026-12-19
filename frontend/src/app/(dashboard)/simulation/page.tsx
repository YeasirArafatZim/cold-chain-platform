"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/console/page-header";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { apiFetch } from "@/lib/api";

export default function SimulationPage() {
  const [origin, setOrigin] = useState("DHK");
  const [dest, setDest] = useState("CTG");
  const [surgeLog, setSurgeLog] = useState<string[]>([]);

  const hubsQuery = useQuery({
    queryKey: ["hubs"],
    queryFn: async () =>
      (await apiFetch<{ code: string; name: string }[]>("/hubs")).data,
  });

  const hubOptions =
    hubsQuery.data?.map((h) => ({
      value: h.code,
      label: `${h.code} — ${h.name}`,
    })) ?? [];

  const bookMutation = useMutation({
    mutationFn: (payload: { idempotencyKey: string; body: object }) =>
      apiFetch("/bookings", {
        method: "POST",
        idempotencyKey: payload.idempotencyKey,
        body: JSON.stringify(payload.body),
      }),
  });

  async function runSurge() {
    const runId = Date.now();
    const deadline = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const tasks = Array.from({ length: 30 }, (_, i) =>
      bookMutation.mutateAsync({
        idempotencyKey: `surge-${runId}-${i}`,
        body: {
          externalId: `SURGE-${runId}-${i}`,
          originHubCode: origin,
          destinationHubCode: dest,
          zone: "CHILLED",
          palletCount: 1,
          cargoType: "PERISHABLE",
          spoilageDeadline: deadline,
        },
      }),
    );
    const settled = await Promise.all(tasks);
    const statuses = settled.map((r) => r.status);
    const booked = statuses.filter((s) => s === 201).length;
    const conflict = statuses.filter((s) => s === 409).length;
    const other = statuses.length - booked - conflict;
    setSurgeLog((prev) => [
      `Surge ${runId}: ${booked} booked (201), ${conflict} conflict (409)${other ? `, ${other} other` : ""}`,
      ...prev.slice(0, 9),
    ]);
    toast.message(`Surge complete: ${booked} ok, ${conflict} 409`);
  }

  async function replayIdempotency() {
    const ext = `REPLAY-${Date.now()}`;
    const key = `replay-${ext}`;
    const body = {
      externalId: ext,
      originHubCode: origin,
      destinationHubCode: dest,
      zone: "CHILLED",
      palletCount: 1,
      cargoType: "PHARMA",
      spoilageDeadline: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
    };
    const a = await bookMutation.mutateAsync({ idempotencyKey: key, body });
    const b = await bookMutation.mutateAsync({ idempotencyKey: key, body });
    toast.message(`Replay: first HTTP ${a.status}, second HTTP ${b.status}`);
    setSurgeLog((prev) => [
      `Idempotency replay ${ext}: ${a.status} then ${b.status}`,
      ...prev.slice(0, 9),
    ]);
  }

  return (
    <div>
      <PageHeader
        title="Simulation Center"
        description="Stress parallel bookings and verify idempotent replay without touching live desk forms."
      />
      <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2">
          <DropdownSelect
            label="Origin hub"
            value={origin}
            options={hubOptions}
            onChange={(v) => v && setOrigin(String(v))}
          />
          <DropdownSelect
            label="Destination hub"
            value={dest}
            options={hubOptions}
            onChange={(v) => v && setDest(String(v))}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void runSurge()}
            disabled={bookMutation.isPending}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            Surge test (30 parallel)
          </button>
          <button
            type="button"
            onClick={() => void replayIdempotency()}
            disabled={bookMutation.isPending}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-50 disabled:opacity-50"
          >
            Idempotency replay
          </button>
        </div>
      </section>
      {surgeLog.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-xs text-zinc-700">
          {surgeLog.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}