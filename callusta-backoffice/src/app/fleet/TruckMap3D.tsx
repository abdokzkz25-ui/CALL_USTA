"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { ROUTES, pointAt } from "@/lib/demo/routes";
import type { MapText, TruckView } from "./FleetLive";

// OpenFreeMap: free vector tiles, no API key; "liberty" ships 3D buildings.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
// Demo time-lapse: moving trucks drive at 80 km/h × SPEEDUP so motion is
// visible. ponytail: simulated positions; replace with driver-app pings.
const SPEEDUP = 5;
const KMH = 80;
// Opens low over the Gebze–Dilovası stretch so the tilt and buildings read as 3D.
const START = { center: [29.47, 40.805] as [number, number], zoom: 11.6, pitch: 62, bearing: -24 };

const routeKm = Object.fromEntries(
  Object.entries(ROUTES).map(([id, r]) => {
    let km = 0;
    for (let i = 1; i < r.points.length; i++) {
      const [a, b] = [r.points[i - 1], r.points[i]];
      km += Math.hypot((b[0] - a[0]) * 84, (b[1] - a[1]) * 111); // ~km per degree at 41°N
    }
    return [id, km];
  })
) as Record<keyof typeof ROUTES, number>;

// Popup built from DOM nodes + textContent so user-typed names can't inject HTML.
function popupFor(t: TruckView, text: MapText) {
  const box = document.createElement("div");
  box.style.cssText = "font:13px/1.45 var(--font-sans);min-width:190px";
  const line = (text: string, css = "") => {
    const d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = css;
    box.appendChild(d);
  };
  line(t.plate, "font-weight:800;font-size:15px;font-family:var(--font-mono)");
  if (t.model) line(t.model, "color:#7a7468;font-size:12px");
  line(t.driver, "margin-top:4px");
  line(t.label, `color:${t.color};font-weight:700`);
  line(`${text.lastSeenCap}: ${t.ago} · ${t.place}`, "color:#7a7468;font-size:12px");
  if (t.destination) line(`${text.destination}: ${t.destination}`);
  if (t.job) line(`${text.activeJob}: ${t.job}`, "margin-top:6px;font-weight:600");
  return box;
}

function markerEl(t: TruckView) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "truck-pin";
  el.style.setProperty("--c", t.color);
  el.setAttribute("aria-label", `${t.plate} · ${t.label}`);
  el.innerHTML = `<span class="truck-pin__arrow"></span><span class="truck-pin__dot"></span>`;
  const plate = document.createElement("span");
  plate.className = "truck-pin__plate";
  plate.textContent = t.plate;
  el.appendChild(plate);
  return el;
}

type Props = { trucks: TruckView[]; focusId: string | null; onFocus: (id: string | null) => void; text: MapText };

export default function TruckMap3D({ trucks, focusId, onFocus, text }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markers = useRef(new Map<string, maplibregl.Marker>());
  const [is3d, setIs3d] = useState(true);
  // Truck the camera is locked on (read every animation frame, so a ref).
  const followRef = useRef<string | null>(null);
  const onFocusRef = useRef(onFocus);
  useEffect(() => { onFocusRef.current = onFocus; }, [onFocus]);

  useEffect(() => {
    const map = new maplibregl.Map({
      container: el.current!,
      style: STYLE,
      ...START,
      maxPitch: 75,
      cooperativeGestures: true, // page scroll stays page scroll; ctrl/⌘ + wheel zooms
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");

    map.on("load", () => {
      if (!trucks.some((t) => t.route)) return; // demo corridors only
      map.addSource("routes", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: Object.values(ROUTES).map((r) => ({
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: r.points.map(([lng, lat]) => [lng, lat]) },
          })),
        },
      });
      map.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": "#d6531c", "line-width": 3, "line-opacity": 0.35, "line-blur": 1 } });
    });

    const pos = new Map<string, { progress: number; dir: 1 | -1 }>();
    const heading = new Map<string, number>();
    for (const t of trucks) {
      const m = new maplibregl.Marker({ element: markerEl(t) })
        .setLngLat([t.lng, t.lat])
        .setPopup(new maplibregl.Popup({ offset: 18, closeButton: false }).setDOMContent(popupFor(t, text)))
        .addTo(map);
      markers.current.set(t.id, m);
      // Clicking a truck on the map selects it too (same as the list).
      m.getElement().addEventListener("click", () => onFocusRef.current(t.id));
      if (t.route && t.progress != null && !t.stale && !t.job) {
        pos.set(t.id, { progress: t.progress, dir: t.dir ?? 1 });
        heading.set(t.id, pointAt(t.route, t.progress).bearing + (t.dir === -1 ? 180 : 0));
      }
    }
    // Only the arrow turns (plates stay upright): screen angle = heading − map bearing.
    const aim = (id: string) =>
      markers.current.get(id)!.getElement().style.setProperty("--rot", `${heading.get(id)! - map.getBearing()}deg`);
    const aimAll = () => heading.forEach((_, id) => aim(id));
    aimAll();
    map.on("rotate", aimAll);
    // While following, the truck is the pivot: a drag orbits the camera
    // around it (left/right turns, up/down tilts) instead of panning away.
    const canvas = map.getCanvasContainer();
    let orbit: { x: number; y: number; bearing: number; pitch: number } | null = null;
    const orbitStart = (e: PointerEvent) => {
      if (!followRef.current || e.button !== 0 || !e.isPrimary) return;
      orbit = { x: e.clientX, y: e.clientY, bearing: map.getBearing(), pitch: map.getPitch() };
      canvas.setPointerCapture(e.pointerId);
    };
    const orbitMove = (e: PointerEvent) => {
      if (!orbit || !followRef.current) return;
      map.jumpTo({
        bearing: orbit.bearing - (e.clientX - orbit.x) * 0.4,
        pitch: Math.min(75, Math.max(0, orbit.pitch - (e.clientY - orbit.y) * 0.25)),
      });
    };
    const orbitEnd = () => { orbit = null; };
    canvas.addEventListener("pointerdown", orbitStart);
    canvas.addEventListener("pointermove", orbitMove);
    canvas.addEventListener("pointerup", orbitEnd);
    canvas.addEventListener("pointercancel", orbitEnd);

    // Animate moving trucks along their road; off under reduced motion.
    let raf = 0;
    let last = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const byId = new Map(trucks.map((t) => [t.id, t]));
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      for (const [id, s] of pos) {
        const t = byId.get(id)!;
        s.progress += (s.dir * (KMH * SPEEDUP * dt)) / 3600 / routeKm[t.route!];
        if (s.progress > 1 || s.progress < 0) {
          s.dir = s.dir === 1 ? -1 : 1; // turn round at the end of the corridor
          s.progress = Math.min(Math.max(s.progress, 0), 1);
        }
        const p = pointAt(t.route!, s.progress);
        markers.current.get(id)!.setLngLat([p.lng, p.lat]);
        heading.set(id, p.bearing + (s.dir === -1 ? 180 : 0));
        aim(id);
        // Keep the followed truck centred; skip while a flyTo/zoom animation runs.
        if (followRef.current === id && !map.isMoving()) map.setCenter([p.lng, p.lat]);
      }
      raf = requestAnimationFrame(tick);
    };
    if (!reduce) raf = requestAnimationFrame(tick);

    mapRef.current = map;
    const byMarker = markers.current;
    return () => {
      cancelAnimationFrame(raf);
      map.remove();
      byMarker.clear();
      mapRef.current = null;
    };
  }, [trucks, text]);

  useEffect(() => {
    followRef.current = focusId;
    markers.current.forEach((mk, id) => mk.getElement().classList.toggle("truck-pin--followed", id === focusId));
    const m = focusId ? markers.current.get(focusId) : null;
    const map = mapRef.current;
    if (!map) return;
    // Panning would fight the follow; the orbit handler takes the drag instead.
    if (focusId) { map.dragPan.disable(); map.dragRotate.disable(); }
    else { map.dragPan.enable(); map.dragRotate.enable(); }
    if (!m) return;
    map.flyTo({ center: m.getLngLat(), zoom: 15.5, pitch: 65, bearing: map.getBearing() + 25, duration: 1600 });
    if (!m.getPopup()?.isOpen()) m.togglePopup();
  }, [focusId]);

  function showAll() {
    onFocus(null);
    const map = mapRef.current;
    if (!map || !trucks.length) return;
    const b = new maplibregl.LngLatBounds();
    trucks.forEach((t) => b.extend([t.lng, t.lat]));
    map.fitBounds(b, { padding: 60, pitch: is3d ? 45 : 0, bearing: is3d ? -18 : 0, duration: 1200 });
  }

  function toggle3d() {
    const map = mapRef.current;
    if (!map) return;
    const next = !is3d;
    setIs3d(next);
    map.easeTo({ pitch: next ? START.pitch : 0, bearing: next ? START.bearing : 0, duration: 800 });
  }

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full min-h-80 w-full" aria-label={text.aria} />
      <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-2">
        <span className="pointer-events-auto flex gap-1.5">
        <button type="button" onClick={showAll} className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-bold text-ink shadow-md ring-1 ring-black/5 transition hover:bg-white">
          {text.allFleet}
        </button>
        <button type="button" onClick={toggle3d} className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-bold text-ink shadow-md ring-1 ring-black/5 transition hover:bg-white">
          {is3d ? text.view2d : text.view3d}
        </button>
        </span>
        {trucks.some((t) => t.route) && <span className="rounded-md bg-ink/80 px-2 py-1 text-[11px] font-medium text-white">{text.demoSpeed.replace("{n}", String(SPEEDUP))}</span>}
        {focusId && (
          <span className="pointer-events-auto flex items-center gap-2 rounded-lg bg-white/95 py-1 pr-1 pl-2.5 text-xs shadow-md ring-1 ring-black/5" aria-live="polite">
            <span className="size-2 animate-pulse rounded-full bg-accent" aria-hidden />
            <span className="font-semibold">{text.following}</span>
            <span className="font-mono font-bold">{trucks.find((t) => t.id === focusId)?.plate}</span>
            <button type="button" onClick={() => onFocus(null)} className="rounded-md bg-ink px-2 py-1 font-bold text-white transition hover:bg-ink/85">
              {text.stopFollowing}
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
