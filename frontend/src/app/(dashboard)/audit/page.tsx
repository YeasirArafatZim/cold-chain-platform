"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/console/page-header";
import { apiFetch } from "@/lib/api";

type AuditRow = {
  id: number;
  createdAt: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  payload: unknown;
};

export default function AuditPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["audit"],
    queryFn: async () => (await apiFetch<AuditRow[]>("/audit?limit=200")).data,
  });

  return (
    <div>
      <PageHeader
        title="Audit Logs"
        description="Immutable record of bookings, disruptions, rescue decisions, and overrides."
      />
      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-600">
            <tr>
              <th className="p-3">Time</th>
              <th className="p-3">Actor</th>
              <th className="p-3">Action</th>
              <th className="p-3">Entity</th>
              <th className="p-3">Payload</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td className="p-3 text-zinc-500" colSpan={5}>
                  Loading…
                </td>
              </tr>
            ) : (
              data?.map((row) => (
                <tr key={row.id} className="border-t border-zinc-100 align-top">
                  <td className="whitespace-nowrap p-3 font-mono text-xs">
                    {new Date(row.createdAt).toLocaleString()}
                  </td>
                  <td className="p-3">{row.actor}</td>
                  <td className="p-3 font-medium">{row.action}</td>
                  <td className="p-3">
                    {row.entity} #{row.entityId}
                  </td>
                  <td className="max-w-md p-3">
                    <pre className="overflow-x-auto text-xs text-zinc-600">
                      {JSON.stringify(row.payload, null, 0)}
                    </pre>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}