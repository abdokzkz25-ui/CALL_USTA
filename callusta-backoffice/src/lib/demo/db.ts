// Demo mode — in-memory stand-in for the Supabase database. Same table and
// column names as supabase/migrations, except the Türkiye additions
// (fleets.tax_number instead of mc_dot_number; jobs.truck_plate/location),
// so pages read the same shapes they always did. Lives on globalThis so it survives dev-server hot reloads;
// a full server restart resets it to the seed below. Separate from the
// mobile app's own demo data (callusta-app/src/data/demoDb.ts) — the two
// apps don't share state in demo mode.

import type { Role } from "@/lib/auth/profile";
import { seedMarmaraKuzey } from "./marmaraKuzey";
import type { RouteId } from "./routes";

export type ProfileRow = {
  id: string;
  email: string;
  password: string;
  role: Role;
  full_name: string | null;
  fleet_id: string | null;
};

export type FleetRow = {
  id: string;
  name: string;
  tax_number: string | null; // vergi numarası (replaces the US-only MC/DOT number)
  billing_contact_name: string;
  billing_contact_email: string;
  payment_method_id: string;
  approval_threshold: number;
  net_terms_days: number;
  status: "pending" | "approved";
};

export type JobRow = {
  id: string;
  fleet_id: string | null;
  driver_id: string;
  status: string;
  category: string | null;
  subcategory: string | null;
  description: string | null;
  truck_plate: string | null;
  location: string | null;
  request_type: "repair" | "tow_only" | "tow_and_repair";
  price_range_min: number | null;
  price_range_max: number | null;
  range_comment: string | null;
  range_accepted_at: string | null;
  range_approved_by: string | null;
  range_decided_at: string | null;
  quote_approved_by: string | null;
  quote_decided_at: string | null;
  tow_approved_by: string | null;
  tow_decided_at: string | null;
  provider_name: string | null; // usta / servis / çekici firması (demo: denormalised, no providers table)
  cancel_reason: string | null;
  cancelled_by: string | null;
  fleet_decision_reason: string | null;
  fleet_pending_since: string | null;
  fleet_escalated_at: string | null;
  created_at: string;
};

export type QuoteRow = { id: string; job_id: string; total: number; status: string };
export type FleetDriverRow = { fleet_id: string; driver_id: string; role_in_fleet: string; joined_at: string };
export type FleetInviteRow = { id: string; fleet_id: string; token: string; created_at: string; expires_at: string; used_by: string | null; used_at: string | null };
export type FleetInvoiceRow = { id: string; fleet_id: string; amount: number; status: string; issued_at: string; due_at: string };
export type PaymentMethodRow = { id: string; name: string };
// Last reported position of a fleet truck. Demo-only table — the real app
// would get this from the driver app's location pings.
export type TruckRow = {
  id: string;
  fleet_id: string;
  plate: string;
  driver_id: string | null;
  lat: number;
  lng: number;
  last_seen_at: string;
  motion: "moving" | "stopped";
  place: string;
  model?: string;
  // Moving trucks only: which demo road they're on, how far along (0..1)
  // and which way, so the 3D map can animate them.
  route?: RouteId;
  progress?: number;
  dir?: 1 | -1;
};

export type LeadRow = {
  id: string;
  type: "bireysel" | "esnaf" | "filo" | "usta";
  name: string;
  phone: string;
  company: string;
  extra: string;
  created_at: string;
};

type Db = {
  leads: LeadRow[];
  profiles: ProfileRow[];
  fleets: FleetRow[];
  jobs: JobRow[];
  quotes: QuoteRow[];
  fleet_drivers: FleetDriverRow[];
  fleet_invites: FleetInviteRow[];
  fleet_invoices: FleetInvoiceRow[];
  payment_methods: PaymentMethodRow[];
  trucks: TruckRow[];
};

export const DEMO_PASSWORD = "demo1234";

export function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

/** When the seed ran. Seeded "last seen" ages are relative to this, so a
 * server left running for hours doesn't turn every demo truck stale. */
// Lives on globalThis next to the db (which survives hot reloads), so the
// two never disagree about when the seed ran.
const g = globalThis as unknown as { __callustaSeededAtV4?: number };
export const SEEDED_AT = (g.__callustaSeededAtV4 ??= Date.now());
/** Demo clock for a seeded timestamp: keeps its original age; real updates pass through. */
export const demoAge = (iso: string, now: number) => {
  const t = new Date(iso).getTime();
  return t <= SEEDED_AT ? SEEDED_AT - t : now - t;
};
const minutesAgo = (m: number) => new Date(SEEDED_AT - m * 60_000).toISOString();
// Dated inside the current calendar month (clamped to its first moment), so
// the dashboard's "bu ay" numbers are stable whatever day the server starts.
function thisMonth(days: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return new Date(Math.max(now.getTime() - days * 86_400_000, start)).toISOString();
}
function lastMonth(day: number) {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - 1, day, 10).toISOString();
}

function job(fields: Partial<JobRow> & Pick<JobRow, "id" | "status">): JobRow {
  return {
    fleet_id: "demo-fleet",
    driver_id: "demo-fleet-driver",
    category: null,
    subcategory: null,
    description: null,
    truck_plate: null,
    location: null,
    request_type: "repair",
    price_range_min: null,
    price_range_max: null,
    range_comment: null,
    range_accepted_at: null,
    range_approved_by: null,
    range_decided_at: null,
    quote_approved_by: null,
    quote_decided_at: null,
    tow_approved_by: null,
    tow_decided_at: null,
    provider_name: null,
    cancel_reason: null,
    cancelled_by: null,
    fleet_decision_reason: null,
    fleet_pending_since: null,
    fleet_escalated_at: null,
    created_at: minutesAgo(30),
    ...fields,
  };
}

function seed(): Db {
  const D = DEMO_PASSWORD;
  const driver = (id: string, email: string, full_name: string, fleet_id = "demo-fleet"): ProfileRow =>
    ({ id, email, password: D, role: "driver", full_name, fleet_id });
  const KEMAL = "Kemal Usta Mobil Dizel";
  const HASAN = "Hasan Usta Oto Elektrik";
  const DEMIR = "Demir Ağır Vasıta Servis";
  const KORFEZ = "Körfez Demo Çekici";

  const mk = seedMarmaraKuzey({ job, minutesAgo, thisMonth, lastMonth }, D);

  const base: Db = {
    // All names, companies, plates and positions below are fictional demo data.
    leads: [],
    profiles: [
      { id: "demo-manager", email: "manager@demo.callusta", password: D, role: "fleet_manager", full_name: "Ayşe Yılmaz", fleet_id: "demo-fleet" },
      driver("demo-fleet-driver", "fleet@demo.callusta", "Mehmet Kaya"),
      driver("demo-fleet-driver-2", "driver2@demo.callusta", "Hasan Demir"),
      driver("demo-driver-3", "driver3@demo.callusta", "Ali Öztürk"),
      driver("demo-driver-4", "driver4@demo.callusta", "Emre Şahin"),
      driver("demo-driver-5", "driver5@demo.callusta", "Murat Aydın"),
      driver("demo-driver-6", "driver6@demo.callusta", "Serkan Çelik"),
      driver("demo-driver-7", "driver7@demo.callusta", "Osman Koç"),
      driver("demo-driver-8", "driver8@demo.callusta", "İbrahim Arslan"),
      // Second fleet — exists only to prove tenant isolation; nothing of it
      // may ever show up on demo-fleet's dashboard.
      { id: "demo-manager-2", email: "manager2@demo.callusta", password: D, role: "fleet_manager", full_name: "Burak Er", fleet_id: "demo-fleet-2" },
      driver("demo-other-driver", "other@demo.callusta", "Kadir Yıldız", "demo-fleet-2"),
    ],
    fleets: [
      {
        id: "demo-fleet", name: "Anadolu Demo Lojistik", tax_number: null, billing_contact_name: "Ayşe Yılmaz",
        billing_contact_email: "manager@demo.callusta", payment_method_id: "pm-transfer", approval_threshold: 5000, net_terms_days: 30, status: "approved",
      },
      {
        id: "demo-fleet-2", name: "Marmara Demo Nakliyat", tax_number: null, billing_contact_name: "Burak Er",
        billing_contact_email: "manager2@demo.callusta", payment_method_id: "pm-card", approval_threshold: 5000, net_terms_days: 30, status: "approved",
      },
    ],
    trucks: [
      { id: "t1", fleet_id: "demo-fleet", plate: "34 ABC 123", driver_id: "demo-fleet-driver", lat: 40.8032, lng: 29.4318, last_seen_at: minutesAgo(2), motion: "stopped", place: "TEM, Gebze çıkışı" },
      { id: "t2", fleet_id: "demo-fleet", plate: "41 KL 2045", driver_id: "demo-fleet-driver-2", lat: 40.7652, lng: 29.7741, last_seen_at: minutesAgo(1), motion: "stopped", place: "D-100, Körfez" },
      { id: "t3", fleet_id: "demo-fleet", plate: "34 TR 7781", driver_id: "demo-driver-3", lat: 40.8858, lng: 29.3561, last_seen_at: minutesAgo(3), motion: "stopped", place: "Kuzey Marmara Otoyolu, Tuzla" },
      { id: "t4", fleet_id: "demo-fleet", plate: "34 FG 5512", driver_id: "demo-driver-4", lat: 40.7889, lng: 29.5312, last_seen_at: minutesAgo(1), motion: "moving", place: "TEM, Dilovası" },
      { id: "t5", fleet_id: "demo-fleet", plate: "41 AB 3307", driver_id: "demo-driver-5", lat: 40.7633, lng: 29.9182, last_seen_at: minutesAgo(4), motion: "moving", place: "D-100, İzmit" },
      { id: "t6", fleet_id: "demo-fleet", plate: "34 KM 9020", driver_id: "demo-driver-6", lat: 40.8215, lng: 29.3027, last_seen_at: minutesAgo(5), motion: "stopped", place: "D-100, Tuzla" },
      { id: "t7", fleet_id: "demo-fleet", plate: "41 ZT 6618", driver_id: "demo-driver-7", lat: 40.7712, lng: 29.7305, last_seen_at: minutesAgo(47), motion: "moving", place: "TEM, Körfez" },
      { id: "t8", fleet_id: "demo-fleet", plate: "34 PL 4410", driver_id: "demo-driver-8", lat: 40.8341, lng: 29.4012, last_seen_at: minutesAgo(2), motion: "stopped", place: "Gebze OSB" },
      { id: "t9", fleet_id: "demo-fleet", plate: "34 RT 1185", driver_id: null, lat: 40.8121, lng: 29.3644, last_seen_at: minutesAgo(1), motion: "moving", place: "D-100, Pendik" },
      { id: "t10", fleet_id: "demo-fleet", plate: "41 HK 7720", driver_id: null, lat: 40.7741, lng: 29.6402, last_seen_at: minutesAgo(2), motion: "moving", place: "TEM, Hereke" },
      { id: "t11", fleet_id: "demo-fleet", plate: "34 NB 3346", driver_id: null, lat: 40.8467, lng: 29.4688, last_seen_at: minutesAgo(1), motion: "moving", place: "Kuzey Marmara Otoyolu, Gebze" },
      { id: "t12", fleet_id: "demo-fleet", plate: "41 SD 9051", driver_id: null, lat: 40.7598, lng: 29.8513, last_seen_at: minutesAgo(3), motion: "moving", place: "D-100, Derince" },
      { id: "t13", fleet_id: "demo-fleet", plate: "34 YV 6627", driver_id: null, lat: 40.8002, lng: 29.3901, last_seen_at: minutesAgo(2), motion: "moving", place: "TEM, Tuzla gişeleri" },
      { id: "t14", fleet_id: "demo-fleet", plate: "41 MC 4408", driver_id: null, lat: 40.7804, lng: 29.5867, last_seen_at: minutesAgo(1), motion: "moving", place: "TEM, Diliskelesi" },
      { id: "x1", fleet_id: "demo-fleet-2", plate: "16 XY 1001", driver_id: "demo-other-driver", lat: 40.8571, lng: 29.2902, last_seen_at: minutesAgo(1), motion: "moving", place: "Tuzla" },
    ],
    jobs: [
      // — waiting on the fleet —
      job({
        id: "demo-job-range", status: "range_pending_fleet_approval", category: "electrical", subcategory: "dashLights", description: "Gösterge paneli ışıkları yanıp sönüyor.",
        truck_plate: "34 ABC 123", location: "TEM Otoyolu, Gebze çıkışı", provider_name: HASAN,
        price_range_min: 5000, price_range_max: 8500, range_comment: "Büyük ihtimalle gevşek şase bağlantısı ya da alternatör kayışı.", fleet_pending_since: minutesAgo(6), created_at: minutesAgo(9),
      }),
      job({
        id: "demo-job-quote", driver_id: "demo-fleet-driver-2", status: "fleet_approval_pending", category: "brakes", subcategory: "airLeak",
        description: "Fren pedalı boşa basıyor, havalı fren basıncı düşük.", truck_plate: "41 KL 2045", location: "D-100, İzmit Körfez", provider_name: DEMIR,
        price_range_min: 8000, price_range_max: 11000, fleet_pending_since: minutesAgo(18), fleet_escalated_at: minutesAgo(2), created_at: minutesAgo(70),
      }),
      job({
        id: "demo-job-tow", driver_id: "demo-driver-3", status: "tow_pending_fleet_approval", request_type: "tow_only", description: "Motor stop etti, çekici gerekiyor.",
        truck_plate: "34 TR 7781", location: "Kuzey Marmara Otoyolu, Tuzla", provider_name: KORFEZ, fleet_pending_since: minutesAgo(4), created_at: minutesAgo(25),
      }),
      // — in progress —
      job({
        id: "demo-job-repairing", driver_id: "demo-driver-6", status: "repairing", category: "diesel", subcategory: "cloggedFilter",
        truck_plate: "34 KM 9020", location: "D-100, Tuzla", provider_name: KEMAL, price_range_min: 3500, price_range_max: 5000, created_at: minutesAgo(95),
      }),
      job({
        id: "demo-job-enroute", driver_id: "demo-driver-8", status: "mechanic_en_route", category: "tire", subcategory: "blowout",
        truck_plate: "34 PL 4410", location: "Gebze OSB", provider_name: KEMAL, price_range_min: 4000, price_range_max: 6000, range_accepted_at: minutesAgo(12), created_at: minutesAgo(30),
      }),
      // — completed this month —
      job({ id: "demo-job-done", driver_id: "demo-fleet-driver-2", status: "completed", category: "engine", subcategory: "overheating", truck_plate: "41 KL 2045", location: "Dilovası OSB, Kocaeli", provider_name: DEMIR, created_at: thisMonth(3) }),
      job({ id: "demo-job-done-2", driver_id: "demo-driver-4", status: "completed", category: "tire", subcategory: "flat", truck_plate: "34 FG 5512", location: "TEM, Dilovası", provider_name: KEMAL, created_at: thisMonth(8) }),
      job({ id: "demo-job-done-3", driver_id: "demo-driver-5", status: "completed", request_type: "tow_only", truck_plate: "41 AB 3307", location: "D-100, İzmit", provider_name: KORFEZ, created_at: thisMonth(12) }),
      job({ id: "demo-job-done-4", status: "completed", category: "electrical", subcategory: "alternator", truck_plate: "34 ABC 123", location: "Tuzla", provider_name: HASAN, created_at: thisMonth(5) }),
      // — cancelled —
      job({
        id: "demo-job-cancel", driver_id: "demo-driver-4", status: "cancelled", category: "trailer", subcategory: "coupling", truck_plate: "34 FG 5512", location: "Gebze",
        provider_name: DEMIR, price_range_min: 6000, price_range_max: 9000, cancelled_by: "fleet_manager", cancel_reason: "Anlaşmalı servisimize yönlendirildi.",
        fleet_decision_reason: "Anlaşmalı servisimize yönlendirildi.", created_at: thisMonth(6),
      }),
      // — completed last month (for the month-over-month comparison) —
      job({ id: "demo-job-lm-1", driver_id: "demo-driver-3", status: "completed", category: "brakes", subcategory: "padsWorn", truck_plate: "34 TR 7781", location: "Tuzla", provider_name: DEMIR, created_at: lastMonth(9) }),
      job({ id: "demo-job-lm-2", driver_id: "demo-driver-7", status: "completed", category: "diesel", subcategory: "defFault", truck_plate: "41 ZT 6618", location: "Körfez", provider_name: KEMAL, created_at: lastMonth(17) }),
      job({ id: "demo-job-lm-3", driver_id: "demo-driver-6", status: "completed", request_type: "tow_only", truck_plate: "34 KM 9020", location: "Gebze", provider_name: KORFEZ, created_at: lastMonth(24) }),
      // — other fleet (must never leak) —
      job({ id: "other-job-1", fleet_id: "demo-fleet-2", driver_id: "demo-other-driver", status: "fleet_approval_pending", category: "engine", truck_plate: "16 XY 1001", location: "Tuzla", provider_name: DEMIR, fleet_pending_since: minutesAgo(3), created_at: minutesAgo(20) }),
      job({ id: "other-job-2", fleet_id: "demo-fleet-2", driver_id: "demo-other-driver", status: "completed", category: "tire", truck_plate: "16 XY 1001", location: "Gebze", provider_name: KEMAL, created_at: thisMonth(2) }),
    ],
    quotes: [
      { id: "demo-quote-1", job_id: "demo-job-quote", total: 9750, status: "pending" },
      { id: "demo-quote-3", job_id: "demo-job-tow", total: 6250, status: "pending" },
      { id: "demo-quote-2", job_id: "demo-job-done", total: 6750, status: "accepted" },
      { id: "demo-quote-4", job_id: "demo-job-repairing", total: 4200, status: "accepted" },
      { id: "demo-quote-5", job_id: "demo-job-done-2", total: 4850, status: "accepted" },
      { id: "demo-quote-6", job_id: "demo-job-done-3", total: 7500, status: "accepted" },
      { id: "demo-quote-7", job_id: "demo-job-done-4", total: 3250, status: "accepted" },
      { id: "demo-quote-8", job_id: "demo-job-lm-1", total: 11400, status: "accepted" },
      { id: "demo-quote-9", job_id: "demo-job-lm-2", total: 5600, status: "accepted" },
      { id: "demo-quote-10", job_id: "demo-job-lm-3", total: 8200, status: "accepted" },
      { id: "other-quote-1", job_id: "other-job-1", total: 99000, status: "pending" },
      { id: "other-quote-2", job_id: "other-job-2", total: 77000, status: "accepted" },
    ],
    fleet_drivers: [
      ...["demo-fleet-driver", "demo-fleet-driver-2", "demo-driver-3", "demo-driver-4", "demo-driver-5", "demo-driver-6", "demo-driver-7", "demo-driver-8"].map(
        (driver_id, i) => ({ fleet_id: "demo-fleet", driver_id, role_in_fleet: "driver", joined_at: minutesAgo(60 * 24 * (40 - i * 3)) })
      ),
      { fleet_id: "demo-fleet-2", driver_id: "demo-other-driver", role_in_fleet: "driver", joined_at: minutesAgo(60 * 24 * 7) },
    ],
    fleet_invites: [],
    fleet_invoices: [],
    payment_methods: [
      { id: "pm-card", name: "Şirket kartı" },
      { id: "pm-transfer", name: "Havale / EFT" },
    ],
  };
  base.profiles.push(...mk.profiles);
  base.fleets.push(mk.fleet);
  base.trucks.push(...mk.trucks);
  base.jobs.push(...mk.jobs);
  base.quotes.push(...mk.quotes);
  base.fleet_drivers.push(...mk.fleet_drivers);
  base.fleet_invites.push(...mk.fleet_invites);
  base.fleet_invoices.push(...mk.fleet_invoices);
  return base;
}

// Key bumped when the seed's shape changes, so a running dev server reseeds
// instead of serving an old-shaped object kept from before a hot reload.
const globalForDb = globalThis as unknown as { __callustaDemoDbV4?: Db };
export const db: Db = (globalForDb.__callustaDemoDbV4 ??= seed());

const MAX_LEADS = 5000;

/** Demo-mode lead store (resets on restart). The same phone + type updates the
 * existing lead instead of piling up duplicates; the list is capped. */
export function addLead(fields: Omit<LeadRow, "id" | "created_at">): LeadRow {
  const leads = (db.leads ??= []);
  const existing = leads.find((l) => l.type === fields.type && l.phone === fields.phone);
  if (existing) return Object.assign(existing, fields, { created_at: new Date().toISOString() });
  const lead = { ...fields, id: newId("lead"), created_at: new Date().toISOString() };
  leads.push(lead);
  if (leads.length > MAX_LEADS) leads.splice(0, leads.length - MAX_LEADS);
  return lead;
}
