// Waiting-time estimate for a branch whose counters all take from one line,
// in the order callNext uses. Each counter picks the next ticket as soon as
// it is free, so the wait is when the first counter frees up after everyone
// ahead has been handed out.

const MINUTE_MS = 60 * 1000;

export interface ServiceTimes {
  avgServiceMinutes: number;
  sessionMinutes: number | null;
}

// A fixed session (e.g. an hour of table rental) is how long the counter is
// taken; otherwise the service's average.
export const serviceMinutes = (service: ServiceTimes) =>
  service.sessionMinutes ?? service.avgServiceMinutes;

// Minutes left on a ticket a counter is handling: its full length until it
// starts, then counting down from servedAt, at least 0.
export function remainingMinutes(
  minutes: number,
  servedAt: Date | null,
  now: Date,
) {
  if (!servedAt) {
    return minutes;
  }
  return Math.max(
    0,
    minutes - (now.getTime() - servedAt.getTime()) / MINUTE_MS,
  );
}

export function estimateWaitMinutes({
  counters,
  busy,
  ahead,
}: {
  // Active counters in the branch.
  counters: number;
  // Minutes left on each ticket a counter is handling.
  busy: number[];
  // Minutes of each waiting ticket ahead, in line order.
  ahead: number[];
}) {
  // When each counter is next free; a branch has at least one.
  const free = [...busy];
  while (free.length < Math.max(1, counters)) {
    free.push(0);
  }
  for (const minutes of ahead) {
    const next = free.indexOf(Math.min(...free));
    free[next] += minutes;
  }
  return Math.ceil(Math.min(...free));
}
