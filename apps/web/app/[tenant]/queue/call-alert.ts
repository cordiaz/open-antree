"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Ticket } from "@/lib/api";

// Rings the customer's phone when their ticket is called, for customers
// without WhatsApp notifications: a chime (repeated until they touch the
// page), a vibration on phones that support it and a tab title that stands
// out. Browsers only play sound after a tap on the page, so taking a ticket
// or the "enable sound" button unlocks it; a screen wake lock keeps the page
// running while the customer waits, since a locked phone pauses it.

const REPEATS = 3;
const REPEAT_MS = 15_000;
const VIBRATION = [400, 200, 400, 200, 400];

function chime(audio: AudioContext) {
  // Two rising notes, three times.
  [0, 0.9, 1.8].forEach((round) => {
    [
      [660, 0],
      [880, 0.25],
    ].forEach(([frequency, offset]) => {
      const start = audio.currentTime + round + offset;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = "triangle";
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.35, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      tone.connect(gain).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.5);
    });
  });
}

export function useCallAlert(ticket: Ticket | null) {
  const audio = useRef<AudioContext | null>(null);
  const [soundReady, setSoundReady] = useState(false);

  // Must run inside a tap or click handler.
  const enableSound = useCallback(() => {
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().then(() => setSoundReady(true));
    } catch {
      // No Web Audio: vibration and the title still work.
    }
  }, []);

  // Any tap on the page unlocks sound too.
  useEffect(() => {
    if (soundReady) return;
    window.addEventListener("pointerdown", enableSound, { once: true });
    return () => window.removeEventListener("pointerdown", enableSound);
  }, [soundReady, enableSound]);

  useEffect(() => () => void audio.current?.close(), []);

  const waiting = ticket?.status === "waiting";
  useWakeLock(waiting && soundReady);

  // Ring once per call (keyed by calledAt), and only for a call that
  // happens while the page is open, not one found on reload.
  const seen = useRef(new Map<string, string | null>());
  const ticketId = ticket?.id;
  const calledKey =
    ticket?.status === "called" ? (ticket.calledAt ?? "called") : null;
  useEffect(() => {
    if (!ticketId) return;
    const known = seen.current.has(ticketId);
    const previous = seen.current.get(ticketId);
    seen.current.set(ticketId, calledKey);
    if (!known || !calledKey || calledKey === previous) return;

    let rings = 0;
    const ring = () => {
      rings += 1;
      if (audio.current?.state === "running") chime(audio.current);
      navigator.vibrate?.(VIBRATION);
    };
    ring();
    const timer = setInterval(() => {
      if (rings >= REPEATS) clearInterval(timer);
      else ring();
    }, REPEAT_MS);
    // Touching the page means they've seen it.
    const stop = () => clearInterval(timer);
    window.addEventListener("pointerdown", stop, { once: true });
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointerdown", stop);
    };
  }, [ticketId, calledKey]);

  // The tab title shows the call even when another tab is in front.
  const code = ticket?.code;
  useEffect(() => {
    if (!calledKey || !code) return;
    const original = document.title;
    document.title = `🔔 Giliran Anda! ${code}`;
    return () => {
      document.title = original;
    };
  }, [calledKey, code]);

  return { soundReady, enableSound };
}

// Keeps the screen on while `active`. The browser drops the lock when the
// page is hidden, so it is taken again when the page shows.
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (released) void lock.release();
      } catch {
        // Denied, e.g. in battery saver: the page still works.
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [active]);
}
