// Pure DB-row -> app-type mappers for the Supabase repositories. No
// react-native / supabase imports so a plain tsx script can test them.
import type { JobRow, MechanicSelf, OpenPoolJob, MatchedProvider, QuoteView } from './jobsRepository';
import type { ChatMessage, Coord, FinishedJob, LineItem } from './fixtures';
import { haversineKm } from '../lib/geo';

type Row = Record<string, any>;
// numeric columns can arrive as strings depending on the client path.
const num = (v: unknown): number | null => (v == null ? null : Number(v));

/** jobs row -> JobRow. Columns already match; only numerics/arrays are normalised. */
export function mapJob(r: Row): JobRow {
  return {
    ...r,
    photos: r.photos ?? [],
    videos: r.videos ?? [],
    safety_flags: r.safety_flags ?? [],
    lat: num(r.lat),
    lng: num(r.lng),
    tow_fee: num(r.tow_fee),
    price_range_min: num(r.price_range_min),
    price_range_max: num(r.price_range_max),
    dropoff_lat: num(r.dropoff_lat),
    dropoff_lng: num(r.dropoff_lng),
  } as JobRow;
}

export function mapPoolJob(r: Row): OpenPoolJob {
  const j = mapJob(r);
  return {
    id: j.id, category: j.category, subcategory: j.subcategory, description: j.description,
    blocking_traffic: j.blocking_traffic, lat: j.lat, lng: j.lng, created_at: j.created_at,
    request_type: j.request_type, mobility: j.mobility,
    released_to_towing_companies: j.released_to_towing_companies,
    released_to_towing_mechanics: j.released_to_towing_mechanics,
    vehicle: j.vehicle,
  };
}

/** Same radius rule as the demo repo: the sight-unseen fallback pool and jobs
 * without coordinates are never filtered out. */
export function filterNear(pool: OpenPoolJob[], coord: Coord, radiusKm: number): OpenPoolJob[] {
  return pool.filter((job) => {
    if (job.request_type === 'tow_and_repair' && job.released_to_towing_companies) return true;
    if (job.lat == null || job.lng == null) return true;
    return haversineKm(coord, { latitude: job.lat, longitude: job.lng }) <= radiusKm;
  });
}

export function mapChat(rows: Row[], userId: string): ChatMessage[] {
  return rows.map((m) => ({ from: m.sender_id === userId ? 'me' : 'them', text: m.text }));
}

/** profiles + mechanic_profiles / towing_company_profiles rows -> MatchedProvider. */
export function mapProvider(kind: MatchedProvider['kind'], profile: Row | null, details: Row | null, fallbackName: string): MatchedProvider {
  const lat = num(details?.lat);
  const lng = num(details?.lng);
  return {
    kind,
    name: profile?.full_name || fallbackName,
    rating: num(details?.rating_avg),
    specialty: ((details?.services as string[] | undefined) ?? []).join(', '),
    coord: lat != null && lng != null ? { latitude: lat, longitude: lng } : null,
  };
}

/** The signup form stores the radius in miles (service_radius_mi); screens use km. */
export function mapMechanicSelf(name: string, m: Row | null): MechanicSelf {
  const mi = num(m?.service_radius_mi);
  return { name, rating: num(m?.rating_avg), radiusKm: mi == null ? null : Math.round(mi * 1.609344), mobileCapable: m?.mobile_capable ?? true, availability: m?.availability ?? false };
}

export function mapQuoteView(job: JobRow, q: Row, provider: MatchedProvider): QuoteView {
  return {
    quoteId: q.id,
    mechanicId: job.mechanic_id,
    towingCompanyId: job.towing_company_id,
    mechanicName: provider.name,
    mechanicRating: provider.rating,
    mechanicSpecialty: provider.specialty,
    categoryId: job.category,
    subissueId: job.subcategory,
    description: job.description ?? '',
    lineItems: (q.line_items ?? []) as LineItem[],
    total: Number(q.total),
    status: q.status,
  };
}

/** Completed jobs + their accepted quotes, reviews and people -> history rows. */
export function mapFinished(jobs: Row[], quotes: Row[], reviews: Row[], people: Row[]): FinishedJob[] {
  return jobs.map((j) => {
    const at = new Date(j.created_at);
    return {
      id: j.id,
      date: `${String(at.getDate()).padStart(2, '0')}.${String(at.getMonth() + 1).padStart(2, '0')}`,
      category: j.category,
      subcategory: j.subcategory,
      isTow: j.request_type !== 'repair',
      mechanicName: people.find((p) => p.id === j.mechanic_id)?.full_name ?? null,
      total: num(quotes.find((q) => q.job_id === j.id && q.status === 'accepted')?.total) ?? 0,
      method: j.fleet_id ? 'fleet' : 'cash', // ADR-004: cash, or billed to the fleet
      rating: num(reviews.find((r) => r.job_id === j.id)?.rating),
    };
  });
}

/** ADR-12/§7.4 — a handed-off job's quote carries the original mechanic's
 * travel fee + diagnostic cut as visible lines. */
export function withHandoffLines(items: LineItem[], total: number, travelFee: number, diagnosticRate: number) {
  const cut = Math.round(total * diagnosticRate * 100) / 100;
  return {
    lineItems: [...items, { key: 'handoffTravel', amount: travelFee }, { key: 'handoffDiagnostic', amount: cut }],
    total: total + travelFee + cut,
  };
}
