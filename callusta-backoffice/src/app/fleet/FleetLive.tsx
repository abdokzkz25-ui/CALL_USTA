"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

export type TruckView = {
  id: string;
  plate: string;
  driver: string;
  lat: number;
  lng: number;
  place: string;
  label: string; // Turkish status label
  color: string; // marker / dot colour
  ago: string; // "3 dk önce"
  stale: boolean;
  job: string | null;
};

// Leaflet touches `window` on import — client only.
const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="grid h-full min-h-80 place-items-center text-sm text-muted">Harita yükleniyor…</div>,
});

export default function FleetLive({ trucks }: { trucks: TruckView[] }) {
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="card grid overflow-hidden lg:grid-cols-[1fr_320px]">
      <div className="relative z-0 h-80 border-b border-panel-line sm:h-[440px] lg:h-[480px] lg:border-r lg:border-b-0">
        <LeafletMap trucks={trucks} focusId={focusId} />
      </div>
      <ul className="max-h-[480px] divide-y divide-panel-line overflow-y-auto">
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
                  {t.stale ? "⚠ " : ""}son konum {t.ago} · {t.place}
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
