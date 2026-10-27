"use client";

import { useEffect, useRef, useState } from "react";
import { getEscalatedJobIds } from "./actions";

// §23 (docs/callusta-complete-job-workflow.md) — the driver's "notify again"
// button (jobs.fleet_escalated_at) is meant to be louder than the
// ambient "a new request showed up in your list" experience. Honest
// limitation, not glossed over: this only works while this /fleet tab is
// actually open in a browser — there is no real push/SMS/email delivery
// to a fleet manager who isn't looking yet (Expo Push doesn't apply here,
// callusta-backoffice isn't the Expo app; a real "reach them anywhere"
// channel is separate, unbuilt infra). This component is the honest,
// buildable-today version of that: a beep + a visible banner, live,
// for whoever currently has the dashboard open.
//
// A plain poll of a server action, same as every other poll in this project.

const POLL_MS = 8000;

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    // A second, slightly higher pulse right after — reads as more
    // "someone needs you" than a single flat tone.
    setTimeout(() => {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.value = 1100;
      gain2.gain.setValueAtTime(0.15, ctx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start();
      osc2.stop(ctx.currentTime + 0.5);
    }, 250);
  } catch {
    // Browser blocked audio without a prior user gesture, or has no
    // AudioContext at all — the visible banner below still carries the
    // signal either way, so this fails silently rather than throwing.
  }
}

export default function EscalationAlert() {
  const [escalatedCount, setEscalatedCount] = useState(0);
  const seenRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let stopped = false;

    const poll = async () => {
      const ids = await getEscalatedJobIds();
      if (stopped) return;
      const newlySeen = ids.filter((id) => !seenRef.current.has(id));
      if (newlySeen.length > 0) beep();
      seenRef.current = new Set(ids);
      setEscalatedCount(ids.length);
    };

    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, []);

  if (escalatedCount === 0) return null;

  return (
    <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
      {escalatedCount === 1
        ? "1 talep uzun süredir bekliyor — şoför tekrar hatırlattı."
        : `${escalatedCount} talep uzun süredir bekliyor — şoförler tekrar hatırlattı.`}
    </div>
  );
}
