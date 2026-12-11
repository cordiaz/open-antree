"use client";

import { useCallback, useSyncExternalStore } from "react";

// Announces calls through the operator's own laptop speaker ("Nomor antrean
// A 27, silakan ke Meja 3"), for shops where customers wait inside: no TV or
// speaker system needed. Uses the browser's built-in speech, switched on per
// laptop and remembered there.

const STORAGE_KEY = "open-antree:voice-call";

// "A027" -> "A, 27": letters spelled out, the number without leading zeros,
// so it is read as "dua puluh tujuh" rather than digit by digit.
export function spokenCode(code: string) {
  const match = /^([A-Za-z]+)0*(\d+)$/.exec(code);
  if (!match) return code;
  return `${match[1].toUpperCase().split("").join(" ")}, ${match[2]}`;
}

// "Counter 01" -> "Counter 1".
const spokenCounter = (name: string) => name.replace(/\b0+(\d)/g, "$1");

function indonesianVoice() {
  return speechSynthesis
    .getVoices()
    .find((voice) => voice.lang.replace("_", "-").toLowerCase().startsWith("id"));
}

// The on/off setting, shared by every hook on the page and other tabs.
const CHANGE_EVENT = "open-antree:voice-call";

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function subscribeEnabled(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

// Voices load asynchronously in some browsers; until they have, assume one.
function subscribeVoices(onChange: () => void) {
  speechSynthesis.addEventListener("voiceschanged", onChange);
  return () => speechSynthesis.removeEventListener("voiceschanged", onChange);
}

const hasIndonesianVoice = () =>
  speechSynthesis.getVoices().length === 0 || indonesianVoice() !== undefined;

const noSubscription = () => () => {};

export function useVoiceCall() {
  const supported = useSyncExternalStore(
    noSubscription,
    () => "speechSynthesis" in window,
    () => false,
  );
  const enabled = useSyncExternalStore(
    subscribeEnabled,
    () => supported && readEnabled(),
    () => false,
  );
  const hasVoice = useSyncExternalStore(
    supported ? subscribeVoices : noSubscription,
    () => !supported || hasIndonesianVoice(),
    () => true,
  );

  const say = useCallback((text: string) => {
    const voice = indonesianVoice();
    // Twice, like a public address system.
    for (let i = 0; i < 2; i++) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "id-ID";
      if (voice) utterance.voice = voice;
      utterance.rate = 0.9;
      speechSynthesis.speak(utterance);
    }
  }, []);

  const announce = useCallback(
    (code: string, counter: string | null) => {
      if (!enabled) return;
      say(
        `Nomor antrean ${spokenCode(code)}${
          counter ? `, silakan ke ${spokenCounter(counter)}` : ""
        }.`,
      );
    },
    [enabled, say],
  );

  const setEnabled = useCallback(
    (on: boolean) => {
      try {
        localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
      } catch {
        // Storage unavailable: the setting can't be kept.
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
      // Also confirms the speaker works, and the click unlocks speech.
      if (on) say("Suara panggilan aktif.");
      else speechSynthesis.cancel();
    },
    [say],
  );

  return { supported, enabled, setEnabled, hasVoice, announce };
}

export function VoiceToggle({
  voice,
}: {
  voice: ReturnType<typeof useVoiceCall>;
}) {
  if (!voice.supported) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={voice.enabled}
        onClick={() => voice.setEnabled(!voice.enabled)}
        className={`rounded-full px-3 py-1 font-semibold ${
          voice.enabled
            ? "bg-blue-600 text-white hover:bg-blue-700"
            : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        {voice.enabled ? "🔊 Suara panggilan: aktif" : "🔇 Suara panggilan: mati"}
      </button>
      {voice.enabled && !voice.hasVoice && (
        <span className="text-xs text-amber-700">
          Suara bahasa Indonesia tidak ada di browser ini; coba Chrome atau
          Edge.
        </span>
      )}
    </div>
  );
}
