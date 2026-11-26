"use client";

// "Show on map" for a job: scrolls up to the live map and follows that truck.
// The map (FleetLive) listens for this event — the jobs list is server-rendered,
// so a window event is the shortest bridge between the two.
export const FOCUS_EVENT = "fleet:focus-plate";

export default function ShowOnMap({ plate, label, urgent = false }: { plate: string; label: string; urgent?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(FOCUS_EVENT, { detail: plate }))}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition ${
        urgent ? "bg-red-700 text-white hover:bg-red-800" : "border border-line text-ink hover:bg-panel"
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 21s7-7.6 7-12a7 7 0 10-14 0c0 4.4 7 12 7 12z" />
        <circle cx="12" cy="9" r="2.5" />
      </svg>
      {label}
    </button>
  );
}
