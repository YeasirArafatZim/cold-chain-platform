"use client";

import { io, type Socket } from "socket.io-client";

const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") ??
  "http://localhost:5000";

let socket: Socket | null = null;

export function getSocket() {
  if (!socket) {
    socket = io(WS_URL, { transports: ["websocket", "polling"] });
  }
  return socket;
}