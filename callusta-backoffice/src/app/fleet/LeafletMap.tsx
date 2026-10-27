"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import type { TruckView } from "./FleetLive";

// Popup built from DOM nodes + textContent, so names typed by users can't
// inject HTML into the map.
function popupFor(t: TruckView) {
  const box = document.createElement("div");
  const line = (text: string, cls = "") => {
    const d = document.createElement("div");
    d.textContent = text;
    if (cls) d.style.cssText = cls;
    box.appendChild(d);
  };
  line(t.plate, "font-weight:700;font-size:14px");
  line(t.driver);
  line(t.label, `color:${t.color};font-weight:600`);
  line(`Son konum: ${t.ago} · ${t.place}`, "color:#7a7468");
  if (t.job) line(`Aktif iş: ${t.job}`, "margin-top:4px");
  return box;
}

export default function LeafletMap({ trucks, focusId }: { trucks: TruckView[]; focusId: string | null }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.CircleMarker>());

  useEffect(() => {
    const map = L.map(el.current!, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları',
    }).addTo(map);
    const byId = markers.current;
    for (const t of trucks) {
      const m = L.circleMarker([t.lat, t.lng], { radius: 10, color: "#fff", weight: 3, fillColor: t.color, fillOpacity: 1 })
        .bindPopup(() => popupFor(t))
        .bindTooltip(Object.assign(document.createElement("span"), { textContent: t.plate }), { direction: "top", offset: [0, -8] })
        .addTo(map);
      byId.set(t.id, m);
    }
    if (trucks.length) map.fitBounds(L.latLngBounds(trucks.map((t) => [t.lat, t.lng])), { padding: [40, 40] });
    else map.setView([40.8, 29.5], 10); // Tuzla–İzmit corridor
    mapRef.current = map;
    return () => {
      map.remove();
      byId.clear();
      mapRef.current = null;
    };
  }, [trucks]);

  useEffect(() => {
    const m = focusId ? markers.current.get(focusId) : null;
    if (!m || !mapRef.current) return;
    mapRef.current.setView(m.getLatLng(), 13);
    m.openPopup();
  }, [focusId]);

  return <div ref={el} className="h-full min-h-80 w-full" aria-label="Tır konum haritası" />;
}
