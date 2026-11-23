"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { RouteId } from "@/lib/demo/routes";
import type { FleetDict } from "./fleet-i18n";

export type MapText = Omit<FleetDict["map"], "privacy">;

export type TruckView = {
  id: string;
  plate: string;
  driver: string;
  lat: number;
  lng: number;
  place: string;
  state: "moving" | "stopped" | "breakdown" | "stale";
  label: string; // translated status label
  color: string; // marker / dot colour
  ago: string; // "3 dk önce" / "3 min ago"
  stale: boolean;
  job: string | null;
  model: string | null;
  route: RouteId | null; // set for moving trucks: the 3D map animates them along it
  progress: number | null;
  dir: 1 | -1;
};

// MapLibre needs WebGL / `window` — client only.
// The loading state can't take props, so it's a language-neutral ellipsis.
const TruckMap3D = dynamic(() => import("./TruckMap3D"), {
  ssr: false,
  loading: () => <div className="grid h-full min-h-80 place-items-center text-sm text-muted">…</div>,
});

export default function FleetLive({ trucks, text }: { trucks: TruckView[]; text: MapText }) {
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="card grid overflow-hidden rounded-2xl shadow-[0_30px_60px_-35px_rgba(32,29,24,0.5)] lg:grid-cols-[1fr_340px]">
      <div className="relative z-0 h-80 border-b border-panel-line sm:h-[520px] lg:h-[600px] lg:border-r lg:border-b-0">
        <TruckMap3D trucks={trucks} focusId={focusId} text={text} />
      </div>
      <ul className="max-h-[420px] divide-y lg:max-h-[600px] divide-panel-line overflow-y-auto">
        {trucks.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => setFocusId(t.id)}
              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-panel ${focusId === t.id ? "bg-panel" : ""}`}
            >
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: t.color }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-bold">{t.plate}</span>
                  <span className="text-xs font-medium" style={{ color: t.color }}>{t.label}</span>
                </span>
                <span className="block truncate text-sm">{t.driver}</span>
                <span className={`block text-xs ${t.stale ? "font-semibold text-red-700" : "text-muted"}`}>
                  {t.stale ? "⚠ " : ""}{text.lastSeen} {t.ago} · {t.place}
                </span>
                {t.job && <span className="mt-0.5 block truncate text-xs text-ink/80">{t.job}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
