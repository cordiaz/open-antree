import type { TicketStatus } from "./api";

export const statusLabel: Record<TicketStatus, string> = {
  waiting: "Menunggu",
  called: "Dipanggil",
  serving: "Sedang dilayani",
  completed: "Selesai",
  skipped: "Dilewati",
  cancelled: "Dibatalkan",
};

export const formatMinutes = (minutes: number) =>
  minutes === 0 ? "Sekarang" : `± ${minutes} menit`;

export type OpeningHours = { opensAt: string; closesAt: string };

const ZONES: Record<string, string> = {
  "Asia/Jakarta": "WIB",
  "Asia/Pontianak": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

// "06.00–22.00 WIB"; closesAt is the last order.
export const formatHours = (hours: OpeningHours, timezone: string) =>
  `${hours.opensAt.replace(":", ".")}–${hours.closesAt.replace(":", ".")} ${
    ZONES[timezone] ?? timezone
  }`;
