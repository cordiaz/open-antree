"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type OperatorBoard as Board } from "@/lib/api";
import { redirectToLoginIfUnauthorized } from "@/lib/session-client";
import { useLiveData } from "@/lib/use-queue-events";
import { LiveIndicator } from "../live-indicator";

type Counter = Board["counters"][number];

// One screen for an operator looking after every counter of a branch: each
// counter's state with its actions, next to the waiting line.
export function OperatorBoard({
  slug,
  initialBoard,
}: {
  slug: string;
  initialBoard: Board;
}) {
  const branchId = initialBoard.branch.id;
  const fetchBoard = useCallback(
    () => api.board(slug, branchId),
    [slug, branchId],
  );
  const {
    data,
    error: pollError,
    refresh,
    connected,
  } = useLiveData(slug, fetchBoard, initialBoard);
  // Counter (or ticket) with an action in flight.
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const now = useNow();

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    setMessage(null);
    try {
      await action();
    } catch (e) {
      if (redirectToLoginIfUnauthorized(e)) return;
      setMessage(e instanceof Error ? e.message : "Aksi gagal");
    } finally {
      await refresh();
      setBusy(null);
    }
  }

  const callNext = (counter: Counter) =>
    run(counter.id, async () => {
      const { ticket } = await api.callNext(slug, counter.id);
      if (!ticket) {
        setMessage("Tidak ada antrian yang menunggu.");
      }
    });
  const transition = (
    counter: Counter,
    action: "start" | "complete" | "skip",
  ) =>
    counter.current &&
    run(counter.id, () => api.transition(slug, counter.current!.id, action));

  const free = data.counters.filter((c) => !c.current).length;
  const called = data.counters.filter(
    (c) => c.current?.status === "called",
  ).length;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Meja / loket · {data.branch.name}
            {!data.branch.open && (
              <span className="ml-2 rounded-full bg-amber-100 px-2.5 py-0.5 align-middle text-xs font-semibold text-amber-800">
                Pengambilan nomor tutup
              </span>
            )}
          </h2>
          <p className="text-sm text-slate-500">
            <span className="font-semibold text-emerald-700">
              {free} kosong
            </span>
            {called > 0 && (
              <>
                {" · "}
                <span className="font-semibold text-amber-700">
                  {called} dipanggil
                </span>
              </>
            )}
            {" · "}
            <span className="font-semibold text-blue-700">
              {data.counters.length - free - called} terisi
            </span>
          </p>
        </div>

        {(message ?? pollError) && (
          <p className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
            {message ?? pollError}
          </p>
        )}

        {data.counters.length === 0 && (
          <p className="mt-4 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
            Belum ada loket aktif di cabang ini.
          </p>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {data.counters.map((counter) => (
            <CounterCard
              key={counter.id}
              slug={slug}
              counter={counter}
              now={now}
              busy={busy === counter.id}
              lineEmpty={data.waiting.length === 0}
              onCallNext={() => callNext(counter)}
              onTransition={(action) => transition(counter, action)}
            />
          ))}
        </div>
      </section>

      <section className="self-start rounded-2xl bg-white p-6 shadow-sm lg:sticky lg:top-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Waiting Queue ({data.waiting.length})
          </h2>
          <LiveIndicator connected={connected} />
        </div>
        <div className="mt-5 space-y-3">
          {data.waiting.length === 0 && (
            <p className="text-sm text-slate-500">Antrian kosong.</p>
          )}
          {data.waiting.map((ticket, index) => (
            <div
              key={ticket.id}
              className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {ticket.code}
                </span>
                {index === 0 && (
                  <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-xs font-semibold text-blue-700">
                    Berikutnya
                  </span>
                )}
                <p className="text-sm text-slate-500">{ticket.service}</p>
              </div>
              {now !== null && (
                <span className="text-sm text-slate-500">
                  {minutesSince(ticket.createdAt, now)} mnt
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

const cardStyle = {
  free: "border-emerald-300",
  called: "border-amber-400",
  serving: "border-blue-400",
};
const badgeStyle = {
  free: "bg-emerald-100 text-emerald-800",
  called: "bg-amber-100 text-amber-800",
  serving: "bg-blue-100 text-blue-800",
};
const badgeLabel = {
  free: "Kosong",
  called: "Dipanggil",
  serving: "Terisi",
};

function CounterCard({
  slug,
  counter,
  now,
  busy,
  lineEmpty,
  onCallNext,
  onTransition,
}: {
  slug: string;
  counter: Counter;
  now: number | null;
  busy: boolean;
  lineEmpty: boolean;
  onCallNext: () => void;
  onTransition: (action: "start" | "complete" | "skip") => void;
}) {
  const ticket = counter.current;
  const state = !ticket
    ? "free"
    : ticket.status === "called"
      ? "called"
      : "serving";

  return (
    <article
      className={`flex flex-col rounded-2xl border-2 bg-white p-5 shadow-sm ${cardStyle[state]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{counter.name}</h3>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeStyle[state]}`}
        >
          {badgeLabel[state]}
        </span>
      </div>

      <div className="mt-3 min-h-20">
        {ticket ? (
          <>
            <p className="text-4xl font-bold text-slate-900">{ticket.code}</p>
            <p className="mt-1 text-sm text-slate-500">
              {ticket.service}
              {now !== null && <> · {since(ticket, now)}</>}
            </p>
          </>
        ) : (
          <p className="pt-2 text-sm text-slate-500">
            {lineEmpty ? "Siap, belum ada yang menunggu." : "Siap dipakai."}
          </p>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        {!ticket && (
          <BoardButton
            primary
            wide
            onClick={onCallNext}
            disabled={busy || lineEmpty}
          >
            Panggil Berikutnya
          </BoardButton>
        )}
        {ticket?.status === "called" && (
          <>
            <BoardButton
              primary
              onClick={() => onTransition("start")}
              disabled={busy}
            >
              Mulai Layani
            </BoardButton>
            <BoardButton onClick={() => onTransition("skip")} disabled={busy}>
              Lewati
            </BoardButton>
          </>
        )}
        {ticket && (
          <BoardButton
            primary={ticket.status === "serving"}
            wide
            onClick={() => onTransition("complete")}
            disabled={busy}
          >
            Selesaikan
          </BoardButton>
        )}
      </div>

      <Link
        href={`/${slug}/operator?counter=${counter.id}`}
        className="mt-3 text-center text-xs text-blue-600 hover:underline"
      >
        Buka layar {counter.name} saja
      </Link>
    </article>
  );
}

function BoardButton({
  primary,
  wide,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  primary?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      className={`${wide ? "col-span-2" : ""} ${
        primary
          ? "bg-blue-600 text-white hover:bg-blue-700"
          : "border border-slate-300 text-slate-700 hover:bg-slate-50"
      } rounded-lg px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50`}
      {...props}
    />
  );
}

// Current time, updated every 30 s. Null until mounted, so server and
// browser (which may be in different time zones) render the same HTML.
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const minutesSince = (iso: string, now: number) =>
  Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });

// "dipanggil 2 mnt lalu", or "mulai 14.05 · 35 mnt" once being served.
function since(ticket: NonNullable<Counter["current"]>, now: number) {
  if (ticket.status === "serving" && ticket.servedAt) {
    return `mulai ${clock(ticket.servedAt)} · ${minutesSince(ticket.servedAt, now)} mnt`;
  }
  return ticket.calledAt
    ? `dipanggil ${minutesSince(ticket.calledAt, now)} mnt lalu`
    : "";
}
