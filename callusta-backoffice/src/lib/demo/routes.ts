// Demo-only road polylines through the pilot corridor, used to place fleet
// trucks on real roads and to animate the moving ones on the 3D map.
// ponytail: hand-picked waypoints, so a truck can sit a few hundred metres
// off the carriageway between them; use a routing engine's geometry (OSRM /
// Valhalla) once real driver pings replace this.

type Waypoint = [lng: number, lat: number, place: string];

export const ROUTES = {
  tem: {
    name: "TEM (O-4)",
    points: [
      [29.1012, 41.0232, "TEM, Ümraniye"],
      [29.2003, 40.9802, "TEM, Ataşehir–Samandıra"],
      [29.3076, 40.9218, "TEM, Kurtköy"],
      [29.3699, 40.8691, "TEM, Tuzla gişeleri"],
      [29.4402, 40.8236, "TEM, Gebze"],
      [29.5302, 40.7937, "TEM, Dilovası"],
      [29.6213, 40.7901, "TEM, Hereke"],
      [29.7489, 40.7725, "TEM, Körfez"],
      [29.9208, 40.7612, "TEM, İzmit"],
      [30.0489, 40.7302, "TEM, Kartepe"],
      [30.2702, 40.7012, "TEM, Sapanca"],
    ] as Waypoint[],
  },
  d100: {
    name: "D-100",
    points: [
      [29.1898, 40.8892, "D-100, Kartal"],
      [29.2552, 40.8768, "D-100, Pendik"],
      [29.3112, 40.8286, "D-100, Tuzla"],
      [29.3702, 40.8052, "D-100, Çayırova"],
      [29.4501, 40.7951, "D-100, Gebze"],
      [29.5402, 40.7802, "D-100, Dilovası"],
      [29.6302, 40.7781, "D-100, Hereke"],
      [29.7702, 40.7652, "D-100, Körfez"],
      [29.8302, 40.7598, "D-100, Derince"],
      [29.9402, 40.7662, "D-100, İzmit"],
    ] as Waypoint[],
  },
  kmo: {
    name: "Kuzey Marmara Otoyolu (O-7)",
    points: [
      [28.6402, 41.1102, "KMO, Hadımköy"],
      [28.8102, 41.2012, "KMO, Arnavutköy"],
      [29.1102, 41.2002, "KMO, Yavuz Sultan Selim Köprüsü"],
      [29.2602, 41.0502, "KMO, Çekmeköy"],
      [29.3402, 40.9602, "KMO, Kurtköy"],
      [29.4702, 40.8602, "KMO, Gebze kuzey"],
      [29.7302, 40.8502, "KMO, Kocaeli kuzey"],
    ] as Waypoint[],
  },
  o5: {
    name: "İzmir Otoyolu (O-5)",
    points: [
      [29.4402, 40.8136, "O-5, Gebze ayrımı"],
      [29.5152, 40.7552, "O-5, Osmangazi Köprüsü"],
      [29.5102, 40.6902, "O-5, Altınova"],
      [29.3102, 40.4902, "O-5, Orhangazi"],
      [29.0602, 40.2502, "O-5, Bursa"],
    ] as Waypoint[],
  },
} as const;

export type RouteId = keyof typeof ROUTES;

const rad = (d: number) => (d * Math.PI) / 180;

/** Position, heading (degrees, 0 = north) and nearest place name at fraction t (0..1) along a route. */
export function pointAt(route: RouteId, t: number) {
  const pts = ROUTES[route].points;
  const segs = pts.length - 1;
  const x = Math.min(Math.max(t, 0), 1) * segs;
  const i = Math.min(Math.floor(x), segs - 1);
  const f = x - i;
  const [lng1, lat1, place1] = pts[i];
  const [lng2, lat2, place2] = pts[i + 1];
  const lng = lng1 + (lng2 - lng1) * f;
  const lat = lat1 + (lat2 - lat1) * f;
  const bearing = (Math.atan2((lng2 - lng1) * Math.cos(rad(lat)), lat2 - lat1) * 180) / Math.PI;
  return { lng, lat, bearing, place: f < 0.5 ? place1 : place2 };
}
