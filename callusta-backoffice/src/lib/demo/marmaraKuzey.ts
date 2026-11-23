// Showcase fleet for demos: "Marmara Kuzey Lojistik A.Ş." — a FICTIONAL
// 48-truck carrier on the Tuzla–Gebze–İzmit corridor (decision D7: real
// businesses never appear in the app). Seeded with one job in every state
// a fleet manager meets, so a walkthrough covers the whole panel. See the
// scenario list in the back-office README.
//
// Login: marmara@demo.callusta / demo1234

import type { FleetDriverRow, FleetInviteRow, FleetInvoiceRow, FleetRow, JobRow, ProfileRow, QuoteRow, TruckRow } from "./db";
import { pointAt, type RouteId } from "./routes";

type Helpers = {
  job: (fields: Partial<JobRow> & Pick<JobRow, "id" | "status">) => JobRow;
  minutesAgo: (m: number) => string;
  thisMonth: (days: number) => string;
  lastMonth: (day: number) => string;
};

export const MK_FLEET = "mk-fleet";
const MANAGER = "mk-manager";

const FIRST = ["Mehmet", "Mustafa", "Ahmet", "Ali", "Hüseyin", "Hasan", "İbrahim", "İsmail", "Osman", "Yusuf", "Murat", "Ömer", "Ramazan", "Halil", "Süleyman", "Abdullah", "Mahmut", "Recep", "Salih", "Kemal", "Fatih", "Kadir", "Emre", "Serkan"];
const LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Yıldırım", "Öztürk", "Aydın", "Özdemir", "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin", "Kara", "Koç", "Kurt", "Özkan", "Şimşek", "Polat", "Erdoğan", "Güneş", "Aksoy"];
const MODELS = ["Mercedes-Benz Actros 1845", "Ford Trucks F-MAX", "Scania R 450", "Volvo FH 500", "MAN TGX 18.510", "Renault Trucks T 480", "DAF XF 480", "BMC Tuğra 1845"];

// Providers are fictional too (same rule as the drivers and the fleet).
const P = {
  kemal: "Kemal Usta Mobil Dizel",
  hasan: "Hasan Usta Oto Elektrik",
  demir: "Demir Ağır Vasıta Servis",
  korfez: "Körfez Demo Çekici",
  frigo: "Sapanca Frigo Teknik",
  sanziman: "Tuzla Şanzıman Merkezi",
  lastik: "Gebze Lastik 7/24",
  orhangazi: "Orhangazi Yol Yardım",
};

// Small deterministic PRNG so the seed is identical on every restart.
function rng(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

export function seedMarmaraKuzey({ job, minutesAgo, thisMonth, lastMonth }: Helpers, password: string) {
  const r = rng(42);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];

  // — 48 trucks, 44 drivers (4 trucks parked at the depot without one) —
  const routes: RouteId[] = ["tem", "tem", "tem", "d100", "d100", "kmo", "kmo", "o5"];
  const profiles: ProfileRow[] = [
    { id: MANAGER, email: "marmara@demo.callusta", password, role: "fleet_manager", full_name: "Selin Aksoy", fleet_id: MK_FLEET },
  ];
  const trucks: TruckRow[] = [];
  for (let i = 0; i < 48; i++) {
    const n = String(i + 1).padStart(3, "0");
    const driverId = i < 44 ? `mk-driver-${n}` : null;
    if (driverId) {
      profiles.push({ id: driverId, email: `surucu${n}@marmarakuzey.demo`, password, role: "driver", full_name: `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`, fleet_id: MK_FLEET });
    }
    const route = pick(routes);
    const progress = r();
    const p = pointAt(route, progress);
    const parked = i >= 44 || i % 9 === 0;
    trucks.push({
      id: `mk-t${n}`,
      fleet_id: MK_FLEET,
      plate: `${i % 3 === 0 ? 41 : 34} MKL ${n}`,
      driver_id: driverId,
      model: pick(MODELS),
      route,
      progress,
      dir: r() < 0.5 ? 1 : -1,
      lat: parked ? 40.8215 : p.lat,
      lng: parked ? 29.3102 : p.lng,
      place: parked ? "Merkez depo, Tuzla Aydınlı" : p.place,
      motion: parked ? "stopped" : "moving",
      // two trucks whose phone stopped reporting (shown as "konum eski")
      last_seen_at: minutesAgo(i === 17 ? 52 : i === 31 ? 95 : 1 + (i % 4)),
    });
  }
  const truck = (i: number) => trucks[i - 1];
  /** Park truck i where its breakdown is, and return the job's location fields. */
  const brokeDown = (i: number, route: RouteId, t: number) => {
    const p = pointAt(route, t);
    Object.assign(truck(i), { lat: p.lat, lng: p.lng, place: p.place, motion: "stopped", route: undefined, last_seen_at: minutesAgo(1) });
    return { truck_plate: truck(i).plate, driver_id: truck(i).driver_id!, location: p.place, fleet_id: MK_FLEET };
  };

  const jobs: JobRow[] = [];
  const quotes: QuoteRow[] = [];
  const add = (j: JobRow, quote?: { total: number; status: string }) => {
    jobs.push(j);
    if (quote) quotes.push({ id: `${j.id}-q`, job_id: j.id, ...quote });
  };

  // — Scenario 1–4: decisions waiting on the manager (one per gate + an escalation) —
  add(job({
    id: "mk-job-reefer", status: "range_pending_fleet_approval", category: "reefer", subcategory: "notCooling", ...brokeDown(5, "tem", 0.52),
    description: "Frigo ünitesi soğutmuyor, dorse içi +6 °C ve yükseliyor. Yük: dondurulmuş gıda, Ankara teslimatı.",
    provider_name: P.frigo, price_range_min: 7500, price_range_max: 12000,
    range_comment: "Muhtemelen kompresör kavraması ya da gaz kaçağı. Parça gerekirse üst sınıra yakın olur.",
    fleet_pending_since: minutesAgo(3), created_at: minutesAgo(11),
  }));
  add(job({
    id: "mk-job-gearbox", status: "fleet_approval_pending", category: "transmission", subcategory: "wontShift", ...brokeDown(12, "d100", 0.74),
    description: "Araç 6. viteste kaldı, vites değişmiyor. Sağ şeride çekildi.",
    provider_name: P.sanziman, price_range_min: 30000, price_range_max: 45000, range_accepted_at: minutesAgo(80),
    range_approved_by: MANAGER, fleet_pending_since: minutesAgo(22), fleet_escalated_at: minutesAgo(5), created_at: minutesAgo(110),
  }), { total: 38400, status: "pending" });
  add(job({
    id: "mk-job-tow", status: "tow_pending_fleet_approval", request_type: "tow_and_repair", ...brokeDown(20, "o5", 0.3),
    description: "Motor stop etti, yeniden çalışmıyor. Köprü yaklaşımında emniyet şeridinde.",
    provider_name: P.korfez, fleet_pending_since: minutesAgo(6), created_at: minutesAgo(35),
  }), { total: 14500, status: "pending" });
  add(job({
    id: "mk-job-tyre", status: "fleet_approval_pending", category: "tire", subcategory: "blowout", ...brokeDown(27, "kmo", 0.62),
    description: "Dorse sol arka lastik patladı. Yedek lastik yok.",
    provider_name: P.lastik, price_range_min: 8000, price_range_max: 11000, range_accepted_at: minutesAgo(40),
    range_approved_by: MANAGER, fleet_pending_since: minutesAgo(2), created_at: minutesAgo(55),
  }), { total: 9800, status: "pending" });

  // — Scenario 5–10: jobs moving without the manager —
  add(job({
    id: "mk-job-enroute", status: "mechanic_en_route", category: "electrical", subcategory: "wontStart", ...brokeDown(2, "d100", 0.25),
    provider_name: P.hasan, price_range_min: 2500, price_range_max: 4500, range_accepted_at: minutesAgo(14), range_approved_by: MANAGER, created_at: minutesAgo(25),
  }));
  add(job({
    id: "mk-job-assess", status: "on_site_assessment", category: "engine", subcategory: "overheating", ...brokeDown(8, "tem", 0.22),
    provider_name: P.demir, price_range_min: 6000, price_range_max: 15000, range_accepted_at: minutesAgo(60), range_approved_by: MANAGER, created_at: minutesAgo(75),
  }));
  add(job({
    id: "mk-job-repairing", status: "repairing", category: "brakes", subcategory: "airLeak", ...brokeDown(15, "d100", 0.12),
    provider_name: P.kemal, price_range_min: 5000, price_range_max: 8000, range_accepted_at: minutesAgo(130), range_approved_by: MANAGER,
    quote_approved_by: MANAGER, quote_decided_at: minutesAgo(45), created_at: minutesAgo(150),
  }), { total: 6900, status: "accepted" });
  add(job({
    id: "mk-job-awaiting-tow", status: "awaiting_tow_for_repair", request_type: "tow_and_repair", category: "engine", subcategory: "lossOfPower", ...brokeDown(33, "tem", 0.93),
    description: "Motor güç kaybediyor, turbo sesi var. Usta fotoğraflardan atölyede tamir önerdi.",
    provider_name: P.demir, price_range_min: 18000, price_range_max: 32000, range_accepted_at: minutesAgo(50), range_approved_by: MANAGER, created_at: minutesAgo(70),
  }));
  add(job({
    id: "mk-job-searching", status: "requested", category: "diesel", subcategory: "defFault", ...brokeDown(38, "tem", 0.84),
    description: "AdBlue arıza lambası yandı, araç limp moda geçti.", created_at: minutesAgo(2),
  }));
  add(job({
    id: "mk-job-nomech", status: "no_mechanic_available", category: "trailer", subcategory: "landingGear", ...brokeDown(41, "o5", 0.86),
    description: "Gece 02:10 — dorse ayağı kalkmıyor. Bölgede nöbetçi usta yok.", created_at: minutesAgo(240),
  }));

  // — Scenario 11–12: cancelled —
  add(job({
    id: "mk-job-cancel-fleet", status: "cancelled", category: "electrical", subcategory: "lights", fleet_id: MK_FLEET, driver_id: truck(9).driver_id!, truck_plate: truck(9).plate,
    location: "TEM, Gebze", provider_name: P.hasan, price_range_min: 2000, price_range_max: 3500, cancelled_by: "fleet_manager",
    cancel_reason: "Araç zaten Gebze bakım randevusuna gidiyor; anlaşmalı serviste yapılacak.", fleet_decision_reason: "Anlaşmalı serviste yapılacak.", created_at: thisMonth(4),
  }));
  add(job({
    id: "mk-job-cancel-driver", status: "cancelled", category: "electrical", subcategory: "fuse", fleet_id: MK_FLEET, driver_id: truck(14).driver_id!, truck_plate: truck(14).plate,
    location: "KMO, Kurtköy", cancelled_by: "driver", cancel_reason: "Sigortayı şoför kendisi değiştirdi.", created_at: thisMonth(9),
  }));

  // — History: completed jobs this month and last month, for spend charts —
  const HISTORY: [cat: string | null, sub: string | null, provider: string, min: number, max: number][] = [
    ["tire", "flat", P.lastik, 4500, 9000], ["brakes", "padsWorn", P.kemal, 5000, 14000], ["electrical", "alternator", P.hasan, 3500, 9000],
    ["engine", "oilLeak", P.demir, 8000, 26000], ["diesel", "cloggedFilter", P.kemal, 3000, 7000], ["transmission", "clutch", P.sanziman, 18000, 42000],
    ["trailer", "doorSeal", P.demir, 2500, 6000], ["reefer", "alarmCode", P.frigo, 4000, 12000], [null, null, P.korfez, 6500, 15000],
  ];
  const completed = (id: string, created_at: string) => {
    const [cat, sub, provider, min, max] = pick(HISTORY);
    const t = truck(1 + Math.floor(r() * 48));
    const total = Math.round((min + r() * (max - min)) / 50) * 50;
    add(job({
      id, status: "completed", fleet_id: MK_FLEET, driver_id: t.driver_id ?? "mk-driver-001", truck_plate: t.plate,
      category: cat, subcategory: sub, request_type: cat ? "repair" : "tow_only", provider_name: provider,
      location: pointAt(pick(routes), r()).place, quote_approved_by: MANAGER, created_at,
    }), { total, status: "accepted" });
  };
  for (let i = 0; i < 18; i++) completed(`mk-done-${i + 1}`, thisMonth(1 + Math.floor(r() * 27)));
  for (let i = 0; i < 15; i++) completed(`mk-lm-${i + 1}`, lastMonth(1 + Math.floor(r() * 27)));

  const fleet: FleetRow = {
    id: MK_FLEET, name: "Marmara Kuzey Lojistik A.Ş.", tax_number: "6120458731", billing_contact_name: "Selin Aksoy",
    billing_contact_email: "marmara@demo.callusta", payment_method_id: "pm-transfer", approval_threshold: 5000, net_terms_days: 45, status: "approved",
  };
  const fleet_drivers: FleetDriverRow[] = profiles
    .filter((p) => p.role === "driver")
    .map((p, i) => ({ fleet_id: MK_FLEET, driver_id: p.id, role_in_fleet: "driver", joined_at: minutesAgo(60 * 24 * (120 - i * 2)) }));
  const fleet_invites: FleetInviteRow[] = [
    { id: "mk-inv-1", fleet_id: MK_FLEET, token: "mk-7f3a91c2", created_at: thisMonth(6), expires_at: new Date(Date.now() + 8 * 86_400_000).toISOString(), used_by: null, used_at: null },
    { id: "mk-inv-2", fleet_id: MK_FLEET, token: "mk-1b84de07", created_at: thisMonth(20), expires_at: thisMonth(6), used_by: "mk-driver-044", used_at: thisMonth(18) },
  ];
  // Monthly statements = the approved prices of that month's completed jobs.
  const statement = (prefix: string) =>
    quotes.filter((q) => q.job_id.startsWith(prefix) && q.status === "accepted").reduce((s, q) => s + q.total, 0);
  const fleet_invoices: FleetInvoiceRow[] = [
    { id: "mk-fatura-1", fleet_id: MK_FLEET, amount: statement("mk-done-"), status: "pending", issued_at: thisMonth(0), due_at: new Date(Date.now() + 45 * 86_400_000).toISOString() },
    { id: "mk-fatura-2", fleet_id: MK_FLEET, amount: statement("mk-lm-"), status: "paid", issued_at: lastMonth(28), due_at: lastMonth(28) },
  ];

  return { profiles, fleet, trucks, jobs, quotes, fleet_drivers, fleet_invites, fleet_invoices };
}
