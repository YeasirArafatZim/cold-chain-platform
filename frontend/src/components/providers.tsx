"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { getSocket } from "@/lib/socket";

export function Providers({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 5_000, refetchOnWindowFocus: true },
        },
      }),
  );

  useEffect(() => {
    const socket = getSocket();
    const invalidate = () => {
      void client.invalidateQueries({ queryKey: ["fleet"] });
      void client.invalidateQueries({ queryKey: ["shipments"] });
      void client.invalidateQueries({ queryKey: ["disruptions"] });
      void client.invalidateQueries({ queryKey: ["overview"] });
      void client.invalidateQueries({ queryKey: ["audit"] });
      void client.invalidateQueries({ queryKey: ["hubs"] });
      void client.invalidateQueries({ queryKey: ["hubs-capacity"] });
    };
    socket.on("fleet.updated", invalidate);
    socket.on("booking.updated", invalidate);
    socket.on("disruption.updated", invalidate);
    socket.on("rescue.updated", invalidate);
    return () => {
      socket.off("fleet.updated", invalidate);
      socket.off("booking.updated", invalidate);
      socket.off("disruption.updated", invalidate);
      socket.off("rescue.updated", invalidate);
    };
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <div className={className ?? "contents"}>{children}</div>
      <Toaster richColors theme="light" position="top-right" />
    </QueryClientProvider>
  );
}