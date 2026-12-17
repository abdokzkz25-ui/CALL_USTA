// Demo drivers, jobs and truck positions for one fleet whose plates start with DEMO-.
// Run from callusta-backoffice:
//   npx tsx --env-file=.env.local scripts/seed-fleet-demo.ts --fleet DELIVERY          seed (safe to re-run)
//   npx tsx --env-file=.env.local scripts/seed-fleet-demo.ts --fleet DELIVERY --watch  keep trucks moving (Ctrl+C stops)
//   npx tsx --env-file=.env.local scripts/seed-fleet-demo.ts --fleet DELIVERY --clean  remove everything it added
// Writes with the service role to whatever project .env.local points at.
import { createClient } from "@supabase/supabase-js";
import { pointAt, type RouteId } from "../src/lib/demo/routes";

const arg = (n: string) => process.argv[process.argv.indexOf(n) + 1];
const has = (n: string) => process.argv.includes(n);
if (!has("--fleet") || !arg("--fleet")) throw new Error("--fleet <name> is required");

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
function ok<R extends { data: unknown; error: { message: string } | null }>(r: R): NonNullable<R["data"]> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<R["data"]>;
}
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const NAMES = ["Ahmet Yılmaz", "Mehmet Kaya", "Mustafa Demir", "Ali Çelik", "Hasan Şahin", "Hüseyin Yıldız", "İbrahim Aydın", "Osman Arslan", "Murat Doğan", "Emre Koç"];
const emailOf = (i: number) => `demo-driver-${i + 1}@callusta-demo.invalid`; // .invalid can never receive mail
const MECHANIC = "demo-mechanic@callusta-demo.invalid"; // a quote must name a provider
const emails = [...NAMES.map((_, i) => emailOf(i)), MECHANIC];

// Never status 'requested': real mechanics and towing companies see those in their open pool.
// [driver/truck index, job columns, quote total, quote status]
type Seed = [number, Record<string, unknown>, number?, string?];
const JOBS: Seed[] = [
  [0, { status: "range_pending_fleet_approval", category: "tire", subcategory: "blowout", price_range_min: 4500, price_range_max: 7000, fleet_pending_since: ago(6), created_at: ago(20) }],
  [1, { status: "fleet_approval_pending", category: "brakes", subcategory: "airLeak", price_range_min: 6000, price_range_max: 9000, range_accepted_at: ago(70), fleet_pending_since: ago(22), fleet_escalated_at: ago(5), created_at: ago(95) }, 8200, "pending"],
  [2, { status: "tow_pending_fleet_approval", request_type: "tow_only", mobility: "immobile", fleet_pending_since: ago(9), created_at: ago(30) }, 12500, "pending"],
  [3, { status: "mechanic_en_route", category: "electrical", subcategory: "wontStart", price_range_min: 3000, price_range_max: 5500, range_accepted_at: ago(25), created_at: ago(50) }],
  [4, { status: "repairing", category: "engine", subcategory: "overheating", price_range_min: 9000, price_range_max: 15000, range_accepted_at: ago(150), created_at: ago(200) }, 13400, "accepted"],
  [5, { status: "completed", category: "diesel", subcategory: "cloggedFilter", created_at: ago(3 * 1440) }, 5600, "accepted"],
  [6, { status: "completed", category: "tire", subcategory: "flat", created_at: ago(6 * 1440) }, 3900, "accepted"],
  [7, { status: "completed", category: "transmission", subcategory: "clutch", created_at: ago(35 * 1440) }, 21000, "accepted"],
  [8, { status: "cancelled", category: "trailer", subcategory: "lights", cancelled_by: "driver", cancel_reason: "Sorun çözüldü", created_at: ago(2 * 1440) }],
];

const DESTINATIONS = ["Ankara Lojistik Üssü", "Bursa OSB", "İzmir Alsancak Limanı", "Kocaeli Derince Limanı", "İstanbul Ambarlı Limanı", "Sakarya 1. OSB", "Eskişehir OSB", "Tekirdağ Asyaport", "Gebze OSB", "Konya OSB"];
const ROUTE_IDS: RouteId[] = ["tem", "d100", "kmo", "o5"];
const started = Date.now();

// Trucks 0-4 broke down, 5-8 parked, 19 has gone quiet, the rest drive.
function position(i: number) {
  const moving = i > 8 && i !== 19;
  const t = (i * 0.137 + (moving ? (Date.now() - started) / 3_600_000 : 0)) % 2; // ~1 h end to end, then back
  const p = pointAt(ROUTE_IDS[i % ROUTE_IDS.length], t > 1 ? 2 - t : t);
  return {
    last_lat: +p.lat.toFixed(6), last_lng: +p.lng.toFixed(6), last_place: p.place,
    last_motion: moving ? "moving" : "stopped", last_seen_at: ago(i === 19 ? 47 : 0),
  };
}

async function main() {
  const fleets = ok(await db.from("fleets").select("id, name").eq("name", arg("--fleet")));
  if (fleets.length !== 1) throw new Error(`Expected one fleet named ${arg("--fleet")}, found ${fleets.length}`);
  const fleetId = fleets[0].id as string;
  const trucks = ok(await db.from("fleet_vehicles").select("id, plate").eq("fleet_id", fleetId).is("archived_at", null).like("plate", "DEMO-%").order("plate"));
  const existing = ok(await db.from("profiles").select("id, email").in("email", emails));

  if (has("--clean")) {
    // Deleting the login cascades to profile, roster, jobs and quotes; the truck is unassigned.
    // Drivers first: their jobs own the quotes that point at the mechanic.
    for (const p of existing.sort((a, b) => Number(a.email === MECHANIC) - Number(b.email === MECHANIC))) ok(await db.auth.admin.deleteUser(p.id));
    ok(await db.from("fleet_vehicles").update({ destination: null, last_lat: null, last_lng: null, last_place: null, last_motion: null, last_seen_at: null }).in("id", trucks.map((t) => t.id)).select("id"));
    return console.log(`removed ${existing.length} demo accounts and their jobs`);
  }
  if (trucks.length < NAMES.length) throw new Error(`Need at least ${NAMES.length} DEMO- trucks, found ${trucks.length}`);

  const idByEmail = new Map(existing.map((p) => [p.email as string, p.id as string]));
  // No password, so nobody can sign in with these accounts.
  const account = async (email: string, full_name: string) =>
    idByEmail.get(email) ?? ok(await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name } })).user!.id;
  const mechanic = await account(MECHANIC, "Demo Usta (demo)");
  ok(await db.from("profiles").update({ role: "mechanic", role_chosen: true }).eq("id", mechanic).select("id"));
  const drivers: string[] = [];
  for (const [i, full_name] of NAMES.entries()) {
    const id = await account(emailOf(i), `${full_name} (demo)`);
    drivers.push(id);
    ok(await db.from("profiles").update({ fleet_id: fleetId, role_chosen: true }).eq("id", id).select("id"));
    ok(await db.from("fleet_drivers").upsert({ fleet_id: fleetId, driver_id: id }).select("driver_id"));
    // Only fill an empty seat; never replace a driver someone assigned by hand.
    ok(await db.from("fleet_vehicles").update({ assigned_driver_id: id }).eq("id", trucks[i].id).is("assigned_driver_id", null).select("id"));
  }

  const old = ok(await db.from("jobs").select("id").in("driver_id", drivers).limit(1));
  if (old.length === 0) {
    try {
      for (const [i, job, total, status] of JOBS) {
        const { last_lat: lat, last_lng: lng } = position(i);
        const row = ok(await db.from("jobs").insert({ driver_id: drivers[i], mechanic_id: mechanic, description: "DEMO", lat, lng, ...job }).select("id").single());
        if (total) ok(await db.from("quotes").insert({ job_id: row.id, mechanic_id: mechanic, total, status }).select("id"));
      }
    } catch (e) {
      // Half a set would make the next run think the jobs already exist.
      await db.from("jobs").delete().in("driver_id", drivers);
      throw e;
    }
  }
  console.log(`${drivers.length} drivers, ${old.length ? "jobs already present" : `${JOBS.length} jobs added`}`);

  const move = async (withDestination: boolean) => {
    for (const [i, t] of trucks.entries()) {
      const patch = { ...position(i), ...(withDestination && { destination: DESTINATIONS[i % DESTINATIONS.length] }) };
      const { error } = await db.from("fleet_vehicles").update(patch).eq("id", t.id);
      if (error) throw new Error(/last_lat|destination|schema cache/.test(error.message) ? "Positions need migration 20261217234500; apply it, then re-run." : error.message);
    }
    console.log(`${new Date().toLocaleTimeString()} ${trucks.length} truck positions updated`);
  };
  await move(true);
  while (has("--watch")) {
    await new Promise((r) => setTimeout(r, 30_000));
    await move(false);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
