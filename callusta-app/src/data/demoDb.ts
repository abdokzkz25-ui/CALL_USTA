// Demo mode — in-memory stand-in for the Supabase database this app used
// to talk to. Same table/column shapes as the old migrations
// (callusta-backoffice/supabase/migrations), so jobsRepository.ts reads
// and writes the same row types it always did. Nothing persists across an
// app reload: every launch starts from the seed below.

import type { VehicleType } from '../lib/vehicle';
import type { JobRow, JobStatus } from './jobsRepository';
import type { LineItem } from './fixtures';
import type { IssueCategoryId } from './issues';
import { driverCoord } from './fixtures';

export type DemoRole = 'driver' | 'mechanic' | 'towing_company';

export type ProfileRow = {
  id: string;
  email: string;
  password: string;
  role: DemoRole;
  full_name: string;
  fleet_id: string | null;
  employment_type: string | null;
  declared_fleet_name: string | null;
  declared_fleet_mc_dot: string | null;
};

export type MechanicProfileRow = {
  id: string;
  services: string[];
  service_radius_km: number;
  mobile_capable: boolean;
  years_experience: number | null;
  offers_towing: boolean;
  shop_address: string | null;
  shop_lat: number | null;
  shop_lng: number | null;
  rating_avg: number | null;
  availability: boolean;
  lat: number | null;
  lng: number | null;
};

export type TowingCompanyProfileRow = {
  id: string;
  service_area_km: number;
  vehicle_types: string[];
  fleet_size: number | null;
  pricing_basis: string | null;
  availability: boolean;
};

export type VehicleRow = { id: string; driver_id: string; type: VehicleType | null; make: string; model: string | null; year: number | null; plate: string | null };

export type QuoteRow = {
  id: string;
  job_id: string;
  mechanic_id: string | null;
  towing_company_id: string | null;
  line_items: LineItem[];
  total: number;
  status: 'pending' | 'accepted' | 'declined' | 'negotiating';
  created_at: string;
};

export type ChatMessageRow = { id: string; job_id: string; sender_id: string; text: string; created_at: string };
export type ReviewRow = { id: string; job_id: string; author_id: string; rating: number; comment: string | null };

let seq = 0;
export function newId(prefix: string) {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

export function nowIso() {
  return new Date().toISOString();
}

// Simulated counterparts — the "other side" of a job when you're only
// running one phone. See simulateCounterparty() below.
export const SIM_MECHANIC_ID = 'sim-mechanic';
export const SIM_TOWING_ID = 'sim-towing';
export const SIM_DRIVER_ID = 'sim-driver';

export const DEMO_PASSWORD = 'demo1234';

const profile = (p: Partial<ProfileRow> & Pick<ProfileRow, 'id' | 'email' | 'role' | 'full_name'>): ProfileRow => ({
  password: DEMO_PASSWORD,
  fleet_id: null,
  employment_type: null,
  declared_fleet_name: null,
  declared_fleet_mc_dot: null,
  ...p,
});

export const db = {
  profiles: [
    profile({ id: 'demo-driver', email: 'driver@demo.callusta', role: 'driver', full_name: 'Ahmet Yılmaz', employment_type: 'owner-operator' }),
    profile({ id: 'demo-fleet-driver', email: 'fleet@demo.callusta', role: 'driver', full_name: 'Mehmet Kaya', fleet_id: 'demo-fleet', employment_type: 'company-driver' }),
    profile({ id: 'demo-mechanic', email: 'mechanic@demo.callusta', role: 'mechanic', full_name: 'Demo Usta' }),
    profile({ id: 'demo-towing', email: 'tow@demo.callusta', role: 'towing_company', full_name: 'Demo Çekici' }),
    profile({ id: SIM_MECHANIC_ID, email: 'sim-mechanic@demo.callusta', role: 'mechanic', full_name: 'Kemal Usta Mobil Dizel' }),
    profile({ id: SIM_TOWING_ID, email: 'sim-towing@demo.callusta', role: 'towing_company', full_name: 'Körfez Demo Çekici' }),
    profile({ id: SIM_DRIVER_ID, email: 'sim-driver@demo.callusta', role: 'driver', full_name: 'Örnek Sürücü' }),
  ] as ProfileRow[],
  mechanic_profiles: [
    {
      id: 'demo-mechanic', services: ['engine', 'electrical', 'brakes'], service_radius_km: 50, mobile_capable: true, years_experience: 8,
      offers_towing: true, shop_address: 'Demo Atölye, Gebze OSB, Kocaeli', shop_lat: 40.8162, shop_lng: 29.4471, rating_avg: 4.8, availability: false, lat: null, lng: null,
    },
    {
      id: SIM_MECHANIC_ID, services: ['diesel', 'electrical'], service_radius_km: 50, mobile_capable: true, years_experience: 12,
      offers_towing: true, shop_address: 'Kemal Usta, Dilovası, Kocaeli', shop_lat: 40.8105, shop_lng: 29.4152, rating_avg: 4.9, availability: true, lat: 40.8105, lng: 29.4152,
    },
  ] as MechanicProfileRow[],
  towing_company_profiles: [
    { id: 'demo-towing', service_area_km: 60, vehicle_types: ['heavy'], fleet_size: 3, pricing_basis: null, availability: false },
    { id: SIM_TOWING_ID, service_area_km: 60, vehicle_types: ['heavy'], fleet_size: 5, pricing_basis: null, availability: true },
  ] as TowingCompanyProfileRow[],
  vehicles: [] as VehicleRow[],
  jobs: [] as JobRow[],
  quotes: [] as QuoteRow[],
  chat_messages: [] as ChatMessageRow[],
  reviews: [] as ReviewRow[],
};

export function baseJob(fields: Partial<JobRow> & Pick<JobRow, 'driver_id'>): JobRow {
  const now = nowIso();
  // Like the database trigger: a snapshot without the plate.
  const v = db.vehicles.filter((x) => x.driver_id === fields.driver_id).at(-1);
  return {
    id: newId('job'),
    vehicle_id: v?.id ?? null,
    vehicle: v ? { type: v.type, make: v.make, model: v.model, year: v.year } : null,
    mechanic_id: null,
    towing_company_id: null,
    status: 'requested',
    category: null,
    subcategory: null,
    description: null,
    photos: [],
    videos: [],
    blocking_traffic: false,
    lat: null,
    lng: null,
    repair_location: null,
    tow_partner: null,
    tow_fee: null,
    fleet_id: null,
    cancel_reason: null,
    cancelled_by: null,
    price_range_min: null,
    price_range_max: null,
    range_comment: null,
    range_accepted_at: null,
    mobility: 'moves',
    request_type: 'repair',
    released_to_towing_companies: false,
    released_to_towing_mechanics: false,
    related_job_id: null,
    warranty_expires_at: null,
    dropoff_address: null,
    dropoff_lat: null,
    dropoff_lng: null,
    handoff_mechanic_id: null,
    handoff_notes: null,
    range_approved_by: null,
    range_decided_at: null,
    quote_approved_by: null,
    quote_decided_at: null,
    tow_approved_by: null,
    tow_decided_at: null,
    fleet_decision_reason: null,
    fleet_pending_since: null,
    fleet_escalated_at: null,
    created_at: now,
    updated_at: now,
    ...fields,
  };
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const daysAgo = (d: number) => minutesAgo(d * 24 * 60);
const near = (dLat: number, dLng: number) => ({ lat: driverCoord.latitude + dLat, lng: driverCoord.longitude + dLng });

// Extra fictional providers and drivers along the TEM / D-100 pilot corridor
// (Tuzla – Gebze – Dilovası – İzmit). Not real businesses.
db.profiles.push(
  profile({ id: 'sim-mechanic-2', email: 'hasan@demo.callusta', role: 'mechanic', full_name: 'Hasan Usta Oto Elektrik' }),
  profile({ id: 'sim-mechanic-3', email: 'demir@demo.callusta', role: 'mechanic', full_name: 'Demir Ağır Vasıta Servis' }),
  profile({ id: 'sim-towing-2', email: 'izmit-cekici@demo.callusta', role: 'towing_company', full_name: 'İzmit Ağır Çekici' }),
  profile({ id: 'sim-fleet-driver-2', email: 'ali@demo.callusta', role: 'driver', full_name: 'Ali Demir', fleet_id: 'demo-fleet', employment_type: 'company-driver' }),
);
db.mechanic_profiles.push(
  {
    id: 'sim-mechanic-2', services: ['electrical', 'brakes'], service_radius_km: 25, mobile_capable: true, years_experience: 9,
    offers_towing: false, shop_address: 'Gebze Sanayi Sitesi, Kocaeli', shop_lat: 40.7921, shop_lng: 29.4598, rating_avg: 4.7, availability: true, lat: 40.7921, lng: 29.4598,
  },
  {
    id: 'sim-mechanic-3', services: ['engine', 'transmission', 'trailer'], service_radius_km: 75, mobile_capable: false, years_experience: 20,
    offers_towing: true, shop_address: 'Tuzla Oto Sanayi, İstanbul', shop_lat: 40.8164, shop_lng: 29.3027, rating_avg: 4.6, availability: true, lat: 40.8164, lng: 29.3027,
  },
);
db.towing_company_profiles.push({ id: 'sim-towing-2', service_area_km: 100, vehicle_types: ['heavy', 'lowbed'], fleet_size: 8, pricing_basis: 'per_km', availability: true });

db.vehicles.push(
  { id: 'veh-1', driver_id: 'demo-driver', type: 'tractor', make: 'Mercedes-Benz', model: 'Actros 1845', year: 2019, plate: '34 ABC 107' },
  { id: 'veh-2', driver_id: 'demo-fleet-driver', type: 'tractor', make: 'Ford Trucks', model: 'F-MAX', year: 2022, plate: '41 ABC 102' },
  { id: 'veh-3', driver_id: 'sim-fleet-driver-2', type: 'tractor', make: 'Scania', model: 'R 450', year: 2020, plate: '34 ABC 104' },
  { id: 'veh-4', driver_id: SIM_DRIVER_ID, type: 'tractor', make: 'Volvo', model: 'FH 500', year: 2018, plate: '41 ABC 105' },
);

// Open-pool jobs so the mechanic and towing-company dashboards have plenty
// to claim without a second phone — one of each kind they can see.
db.jobs.push(
  baseJob({
    driver_id: SIM_DRIVER_ID, category: 'electrical', subcategory: 'dashLights', description: 'Gösterge ışıkları yanıp sönüyor, akü uyarısı yanıyor.',
    ...near(0.01, -0.01), created_at: minutesAgo(2),
  }),
  baseJob({
    driver_id: SIM_DRIVER_ID, category: 'tire', subcategory: 'blowout', description: 'Sağ arka dorse lastiği patladı, yedek yok.', blocking_traffic: true,
    ...near(-0.006, 0.02), created_at: minutesAgo(5),
  }),
  baseJob({
    driver_id: 'sim-fleet-driver-2', fleet_id: 'demo-fleet', category: 'brakes', subcategory: 'airLeak', description: 'Hava kaçağı var, fren basıncı düşüyor.',
    ...near(0.018, 0.03), created_at: minutesAgo(1),
  }),
  baseJob({
    driver_id: SIM_DRIVER_ID, category: 'engine', subcategory: 'overheating', description: 'Hararet yükseldi, motor sesi değişti. Emniyet şeridindeyim.',
    ...near(-0.02, -0.035), created_at: minutesAgo(8),
  }),
  baseJob({
    driver_id: SIM_DRIVER_ID, request_type: 'tow_and_repair', mobility: 'immobile', description: 'Şanzıman kilitlendi, araç hareket etmiyor.',
    ...near(0.004, 0.045), created_at: minutesAgo(3),
  }),
  baseJob({
    driver_id: SIM_DRIVER_ID, request_type: 'tow_only', mobility: 'immobile', released_to_towing_companies: true,
    description: 'Tır çalışmıyor, çekici lazım.', dropoff_address: 'Dilovası Tır Parkı',
    ...near(-0.012, 0.008), created_at: minutesAgo(4),
  }),
  baseJob({
    driver_id: 'sim-fleet-driver-2', fleet_id: 'demo-fleet', request_type: 'tow_only', mobility: 'immobile', released_to_towing_companies: true,
    description: 'Kaza sonrası ön aks hasarlı, lowbed gerekiyor.', dropoff_address: 'Ford Trucks Yetkili Servis, Gebze',
    ...near(0.025, -0.04), created_at: minutesAgo(6),
  }),
);

// Finished jobs + reviews: history for the seeded driver accounts and
// rating data for the providers.
const pastJob = (driver_id: string, mechanic_id: string, category: IssueCategoryId, description: string, days: number, total: number, rating: number, subcategory: string | null = null) => {
  const job = baseJob({ driver_id, mechanic_id, category, subcategory, description, status: 'completed', repair_location: 'mobile', ...near(0, 0), created_at: daysAgo(days), updated_at: daysAgo(days) });
  db.jobs.push(job);
  db.quotes.push({ id: newId('quote'), job_id: job.id, mechanic_id, towing_company_id: null, line_items: [{ key: 'labor', amount: total }], total, status: 'accepted', created_at: daysAgo(days) });
  db.reviews.push({ id: newId('review'), job_id: job.id, author_id: driver_id, rating, comment: null });
};
pastJob('demo-driver', SIM_MECHANIC_ID, 'electrical', 'Alternatör kayışı koptu.', 4, 6750, 5);
pastJob('demo-driver', 'sim-mechanic-2', 'brakes', 'Fren balatası değişimi.', 6, 8400, 4);
pastJob('demo-fleet-driver', 'sim-mechanic-3', 'engine', 'Turbo hortumu patladı.', 9, 10850, 5);
pastJob('demo-fleet-driver', SIM_MECHANIC_ID, 'tire', 'Lastik değişimi, emniyet şeridinde.', 12, 5800, 4);
// Older finished jobs from all providers: the anonymous market range the usta
// sees on the price screen (lib/priceStats). Demo figures, not real market data.
for (const [cat, sub, desc, total, mech, days] of [
  ['tire', 'blowout', 'Ön lastik patladı, yol kenarında değişim.', 6200, SIM_MECHANIC_ID, 15],
  ['tire', 'blowout', 'Dorse lastiği patladı.', 5400, 'sim-mechanic-2', 18],
  ['tire', 'blowout', 'Sağ ön lastik patlak, yedek takıldı.', 7100, 'sim-mechanic-3', 21],
  ['tire', 'flat', 'Lastik inik, tamir edildi.', 2600, 'sim-mechanic-2', 24],
  ['tire', 'blowout', 'Gece lastik patlaması, TEM.', 8300, SIM_MECHANIC_ID, 27],
  ['brakes', 'airLeak', 'Fren hava hortumu kaçak, değişti.', 3900, 'sim-mechanic-2', 14],
  ['brakes', 'airLeak', 'Hava kurutucu ve hortum.', 6800, SIM_MECHANIC_ID, 19],
  ['brakes', 'airLeak', 'Fren körüğü kaçırıyor.', 5200, 'sim-mechanic-3', 23],
  ['brakes', 'padsWorn', 'Balata değişimi ön aks.', 9100, 'sim-mechanic-2', 30],
  ['electrical', 'alternator', 'Alternatör değişimi.', 11500, 'sim-mechanic-2', 16],
  ['electrical', 'wontStart', 'Akü bitik, takviye + akü.', 4800, SIM_MECHANIC_ID, 22],
  ['electrical', 'dashLights', 'Şase bağlantısı gevşek.', 2900, 'sim-mechanic-2', 26],
  ['engine', null, 'Enjektör temizliği.', 14500, 'sim-mechanic-3', 17],
  ['engine', null, 'Su pompası değişimi.', 12800, 'sim-mechanic-3', 29],
] as const) {
  pastJob(SIM_DRIVER_ID, mech, cat, desc, days, total, 5, sub);
}

// Two open requests so a freshly logged-in usta always has something in
// "Açık istekler" (a driver's own request gets claimed by the simulated usta
// within seconds). No pin, so the radius filter never hides them.
for (const [category, subcategory, description, blocking] of [
  ['tire', 'blowout', 'TEM otoyolu Gebze çıkışı, sağ ön lastik patladı. Tır emniyet şeridinde, yük var.', true],
  ['brakes', 'airLeak', 'Fren havası kaçırıyor, basınç düşüyor. D-100 Dilovası, park alanında bekliyor.', false],
] as const) {
  db.jobs.push(baseJob({ driver_id: SIM_DRIVER_ID, category, subcategory, description, blocking_traffic: blocking }));
}

// Jobs a demo scenario wants frozen in one state (overdue fleet approval,
// nobody accepting, …) — simulateCounterparty() leaves these alone.
// Seeded open jobs are not listed here: once an usta claims one, the simulated
// driver has to answer, or the flow stops at "waiting for the driver".
export const simPausedJobIds = new Set<string>();

export function findJob(id: string) {
  return db.jobs.find((j) => j.id === id) ?? null;
}

/** Applies `patch` to job `id` only if `guard` passes against the current
 * row — the in-memory equivalent of an UPDATE ... WHERE that the old
 * Supabase code used for race-safe claims and status gates. Returns the
 * updated row, or null if the guard didn't match. */
export function updateJob(id: string, patch: Partial<JobRow>, guard: (j: JobRow) => boolean = () => true): JobRow | null {
  const job = findJob(id);
  if (!job || !guard(job)) return null;
  Object.assign(job, patch, { updated_at: nowIso() });
  return job;
}

export function latestQuote(jobId: string): QuoteRow | null {
  const rows = db.quotes.filter((q) => q.job_id === jobId);
  return rows.length ? rows[rows.length - 1] : null;
}

export function insertQuote(q: Omit<QuoteRow, 'id' | 'created_at'>): QuoteRow {
  const row = { ...q, id: newId('quote'), created_at: nowIso() };
  db.quotes.push(row);
  return row;
}

// ============================================================
// Counterparty simulation — with no server and usually one phone, nobody
// is on the other end of a job. Every repository read runs this first:
// any job waiting on the party you're NOT signed in as advances on its
// own after a short delay, so a full request → completion walk-through
// works solo. Fleet gates (decided in the web backoffice in the real
// product) auto-approve the same way.
// ============================================================

const STEP_MS = 4000;
const SIM_REPAIR_ITEMS: LineItem[] = [
  { key: 'diagnostic', amount: 1500 },
  { key: 'labor', amount: 4000 },
  { key: 'minorParts', amount: 1250 },
];
const SIM_TOW_ITEMS: LineItem[] = [{ key: 'labor', amount: 9000 }];

const sum = (items: LineItem[]) => items.reduce((s, i) => s + i.amount, 0);

function due(job: JobRow) {
  return Date.now() - new Date(job.updated_at).getTime() >= STEP_MS;
}

export function simulateCounterparty(job: JobRow | null, viewer: DemoRole | null): JobRow | null {
  if (!job || !viewer || !due(job) || simPausedJobIds.has(job.id)) return job;
  const advance = (patch: Partial<JobRow>) => updateJob(job.id, patch);
  const ts = nowIso();

  if (viewer === 'driver') {
    switch (job.status as JobStatus) {
      case 'requested':
        if (job.request_type === 'repair') {
          return advance({
            mechanic_id: SIM_MECHANIC_ID,
            status: job.fleet_id ? 'range_pending_fleet_approval' : 'range_proposed',
            fleet_pending_since: job.fleet_id ? ts : null,
            price_range_min: 5000,
            price_range_max: 8500,
            range_comment: 'Elektrik arızası gibi — muhtemelen gevşek şase bağlantısı ya da alternatör kayışı.',
          });
        }
        insertQuote({
          job_id: job.id,
          mechanic_id: job.request_type === 'tow_and_repair' ? SIM_MECHANIC_ID : null,
          towing_company_id: job.request_type === 'tow_only' ? SIM_TOWING_ID : null,
          line_items: SIM_TOW_ITEMS,
          total: sum(SIM_TOW_ITEMS),
          status: 'pending',
        });
        return advance({
          ...(job.request_type === 'tow_and_repair' ? { mechanic_id: SIM_MECHANIC_ID } : { towing_company_id: SIM_TOWING_ID }),
          status: job.fleet_id ? 'tow_pending_fleet_approval' : 'quoted',
          fleet_pending_since: job.fleet_id ? ts : null,
        });
      case 'range_pending_fleet_approval':
        return advance({ status: 'range_accepted', range_accepted_at: ts, range_approved_by: 'demo-fleet-manager', range_decided_at: ts });
      case 'range_accepted':
        return advance({ status: 'mechanic_en_route' });
      case 'mechanic_en_route':
        return advance({ status: 'on_site_assessment', repair_location: 'mobile' });
      case 'on_site_assessment':
        insertQuote({ job_id: job.id, mechanic_id: job.mechanic_id, towing_company_id: null, line_items: SIM_REPAIR_ITEMS, total: sum(SIM_REPAIR_ITEMS), status: 'pending' });
        return advance({ status: job.fleet_id ? 'fleet_approval_pending' : 'quoted', fleet_pending_since: job.fleet_id ? ts : null });
      case 'fleet_approval_pending':
      case 'tow_pending_fleet_approval': {
        const q = latestQuote(job.id);
        if (q) q.status = 'accepted';
        return advance({ status: 'accepted', quote_approved_by: 'demo-fleet-manager', quote_decided_at: ts });
      }
      case 'accepted':
        return advance({ status: 'repairing' });
      case 'repairing':
        advance({ status: 'completed' });
        if (job.request_type === 'tow_and_repair') createFollowupRepairJob(job.id);
        return findJob(job.id);
      default:
        return job;
    }
  }

  // Viewer is a provider — simulate the driver (and fleet manager).
  switch (job.status as JobStatus) {
    case 'range_proposed':
    case 'range_pending_fleet_approval':
      return advance({ status: 'range_accepted', range_accepted_at: ts });
    case 'quoted':
    case 'fleet_approval_pending':
    case 'tow_pending_fleet_approval': {
      const q = latestQuote(job.id);
      if (q) q.status = 'accepted';
      return advance({ status: 'accepted' });
    }
    default:
      return job;
  }
}

/** In-memory version of migration 0016/0017's create_followup_repair_job:
 * after a tow_and_repair job's tow leg completes, a separate repair job
 * starts at the same mechanic's shop. */
export function createFollowupRepairJob(completedTowJobId: string) {
  const tow = findJob(completedTowJobId);
  if (!tow || db.jobs.some((j) => j.related_job_id === tow.id)) return;
  db.jobs.push(
    baseJob({
      driver_id: tow.driver_id,
      fleet_id: tow.fleet_id,
      mechanic_id: tow.mechanic_id,
      status: 'on_site_assessment',
      repair_location: 'shop',
      category: tow.category,
      subcategory: tow.subcategory,
      description: tow.description,
      mobility: tow.mobility,
      request_type: 'repair',
      related_job_id: tow.id,
      lat: tow.dropoff_lat,
      lng: tow.dropoff_lng,
    }),
  );
}
