"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/console/page-header";
import { DropdownSelect } from "@/components/ui/dropdown-select";
import { apiFetch } from "@/lib/api";
import { cargoLabel, zoneLabel } from "@/lib/labels";

const fieldClass =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-200";

type Hub = { code: string; name: string };
type BookingResult = {
  confirmationId: number;
  bookingReference: string;
  status: string;
  originHubCode: string;
  destinationHubCode: string;
  zone: string;
  assignedTrucks: {
    truckCode: string;
    registrationNumber: string;
    allocatedPallets: number;
    remainingFreeSlots: number;
    totalSlots: number;
  }[];
  allocationResult: string;
};

type ShipmentRow = {
  id: number;
  externalId: string;
  status: string;
  zone: string;
  cargoType: string;
  palletCount: number;
  originHub: { code: string };
  destinationHub: { code: string };
  allocations: {
    palletCount: number;
    truck: { code: string; registrationNumber: string };
  }[];
};

export default function BookingsPage() {
  const [origin, setOrigin] = useState("DHK");
  const [dest, setDest] = useState("CTG");
  const [zone, setZone] = useState<"CHILLED" | "FROZEN">("CHILLED");
  const [cargo, setCargo] = useState<"PHARMA" | "SEAFOOD" | "PERISHABLE">(
    "PHARMA",
  );
  const [pallets, setPallets] = useState(1);
  const [externalId, setExternalId] = useState("");
  const [bookingRef, setBookingRef] = useState("");
  const [lastResult, setLastResult] = useState<BookingResult | null>(null);

  const hubsQuery = useQuery({
    queryKey: ["hubs"],
    queryFn: async () => (await apiFetch<Hub[]>("/hubs")).data,
  });

  const hubOptions = useMemo(
    () =>
      (hubsQuery.data ?? []).map((h) => ({
        value: h.code,
        label: `${h.code} — ${h.name}`,
      })),
    [hubsQuery.data],
  );

  const shipmentsQuery = useQuery({
    queryKey: ["shipments"],
    queryFn: async () => (await apiFetch<ShipmentRow[]>("/shipments")).data,
  });

  const bookMutation = useMutation({
    mutationFn: async () => {
      const ext =
        externalId.trim() ||
        `EXT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const ref =
        bookingRef.trim() || `BOOK-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return apiFetch<BookingResult>("/bookings", {
        method: "POST",
        idempotencyKey: ref,
        body: JSON.stringify({
          externalId: ext,
          originHubCode: origin,
          destinationHubCode: dest,
          zone,
          palletCount: pallets,
          cargoType: cargo,
          spoilageDeadline: new Date(
            Date.now() + 8 * 60 * 60 * 1000,
          ).toISOString(),
        }),
      });
    },
    onSuccess: (res) => {
      if (res.status === 201) {
        setLastResult(res.data);
        toast.success("Booking confirmed");
      } else {
        toast.error(JSON.stringify(res.data));
      }
      void shipmentsQuery.refetch();
    },
  });

  return (
    <div>
      <PageHeader
        title="Bookings & Shipments"
        description="Atomic multi-truck booking with idempotent booking reference."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-medium">New booking</h2>
          <div className="grid gap-3">
            <DropdownSelect label="Origin hub" value={origin} options={hubOptions} onChange={(v) => v && setOrigin(String(v))} />
            <DropdownSelect label="Destination hub" value={dest} options={hubOptions} onChange={(v) => v && setDest(String(v))} />
            <DropdownSelect
              label="Required temperature"
              value={zone}
              options={[
                { value: "CHILLED", label: zoneLabel.CHILLED },
                { value: "FROZEN", label: zoneLabel.FROZEN },
              ]}
              onChange={(v) => v && setZone(v as "CHILLED" | "FROZEN")}
            />
            <DropdownSelect
              label="Cargo type"
              value={cargo}
              options={Object.entries(cargoLabel).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(v) =>
                v && setCargo(v as "PHARMA" | "SEAFOOD" | "PERISHABLE")
              }
            />
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Number of pallets</span>
              <input type="number" min={1} className={fieldClass} value={pallets} onChange={(e) => setPallets(Number(e.target.value))} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Shipment external ID (optional)</span>
              <input className={fieldClass} value={externalId} onChange={(e) => setExternalId(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">Booking reference / idempotency key</span>
              <input className={fieldClass} value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} placeholder="auto-generated if empty" />
            </label>
            <button type="button" onClick={() => void bookMutation.mutate()} className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">
              Create booking
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-medium">Booking confirmation</h2>
          {!lastResult ? (
            <p className="text-sm text-zinc-500">No booking yet.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              <Row k="Confirmation" v={`#${lastResult.confirmationId}`} />
              <Row k="Status" v={lastResult.status} />
              <Row k="Allocation" v={lastResult.allocationResult} />
              <Row k="Route" v={`${lastResult.originHubCode} → ${lastResult.destinationHubCode}`} />
              <Row k="Reference" v={lastResult.bookingReference} />
              <div className="pt-2">
                <p className="font-medium">Assigned trucks</p>
                <ul className="mt-1 space-y-1">
                  {lastResult.assignedTrucks.map((t) => (
                    <li key={t.truckCode} className="rounded border border-zinc-100 p-2">
                      {t.truckCode} ({t.registrationNumber}) — {t.allocatedPallets} pallets;{" "}
                      {t.remainingFreeSlots}/{t.totalSlots} remaining
                    </li>
                  ))}
                </ul>
              </div>
            </dl>
          )}
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm">
        <h2 className="border-b border-zinc-100 p-4 text-lg font-medium">
          Shipment history
        </h2>
        <div className="max-h-[28rem] overflow-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 bg-zinc-50 text-left text-zinc-600">
              <tr>
                <th className="p-3">Shipment</th>
                <th className="p-3">Status</th>
                <th className="p-3">Route</th>
                <th className="p-3">Temperature</th>
                <th className="p-3">Cargo</th>
                <th className="p-3">Pallets</th>
                <th className="p-3">Allocations</th>
              </tr>
            </thead>
            <tbody>
              {shipmentsQuery.isLoading ? (
                <tr>
                  <td className="p-3 text-zinc-500" colSpan={7}>
                    Loading…
                  </td>
                </tr>
              ) : shipmentsQuery.data?.length === 0 ? (
                <tr>
                  <td className="p-3 text-zinc-500" colSpan={7}>
                    No shipments yet.
                  </td>
                </tr>
              ) : (
                shipmentsQuery.data?.map((s) => (
                  <tr key={s.id} className="border-t border-zinc-100 align-top">
                    <td className="p-3 font-medium">{s.externalId}</td>
                    <td className="p-3">{s.status}</td>
                    <td className="p-3 whitespace-nowrap">
                      {s.originHub.code} → {s.destinationHub.code}
                    </td>
                    <td className="p-3">{zoneLabel[s.zone] ?? s.zone}</td>
                    <td className="p-3">{cargoLabel[s.cargoType] ?? s.cargoType}</td>
                    <td className="p-3">{s.palletCount}</td>
                    <td className="p-3 text-zinc-600">
                      {s.allocations.length === 0 ? (
                        "—"
                      ) : (
                        <ul className="space-y-1">
                          {s.allocations.map((a, i) => (
                            <li key={i}>
                              {a.truck.code} ({a.palletCount} pl)
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-zinc-50 pb-1">
      <dt className="text-zinc-500">{k}</dt>
      <dd className="font-medium text-zinc-900">{v}</dd>
    </div>
  );
}