import { db, newId, type FleetDriverRow, type FleetInviteRow, type FleetInvoiceRow, type JobRow, type QuoteRow, type TruckRow } from "@/lib/demo/db";
import { isPublicDemoBuild, isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

// Fleet dashboard data. Real mode = the per-request server client (user JWT,
// RLS scopes everything to the manager's own fleet); demo mode = in-memory db.
// Never the service role.

import type { FleetTruckCsvRow } from "./fleet-csv";

export type FleetInfo = { name: string; tax_number: string | null; net_terms_days: number; status: string };
export type FleetVehicle = {
  id: string; plate: string; truck_type: string; make: string | null; model: string | null; year: number | null;
  depot_id: string | null; depot_name: string | null; depot_address: string | null;
  destination: string | null; assigned_driver_id: string | null; archived_at: string | null;
};
export type FleetDepot = { id: string; name: string; address: string; latitude: number; longitude: number };
// Result of a vehicle write; the UI maps each code to a message.
export type VehicleResult = { code: "ok" | "duplicatePlate" | "driverTaken" | "notAllowed" | "failed"; count?: number };
export type VehiclePatch = Partial<{
  depot_id: string; plate: string; truck_type: string; make: string | null; model: string | null; year: number | null;
  destination: string | null; assigned_driver_id: string | null; archived_at: string | null;
}>;
export type FleetData = {
  fleet: FleetInfo | null;
  jobs: JobRow[]; // newest first
  quotes: QuoteRow[];
  roster: Pick<FleetDriverRow, "driver_id">[];
  names: Record<string, string | null>; // profile id -> full name
  invites: FleetInviteRow[];
  invoices: FleetInvoiceRow[];
  trucks: TruckRow[]; // live GPS only; depot coordinates are never positions
  vehicles: FleetVehicle[];
  depots: FleetDepot[];
  vehiclesError: boolean; // load failed: show an error, never a false zero
};

const PENDING_STATUSES = ["range_pending_fleet_approval", "fleet_approval_pending", "tow_pending_fleet_approval"];

export async function getFleetInfo(fleetId: string): Promise<FleetInfo | null> {
  if (!isSupabaseConfigured()) {
    const f = db.fleets.find((x) => x.id === fleetId);
    return f ? { name: f.name, tax_number: f.tax_number, net_terms_days: f.net_terms_days, status: "approved" } : null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("fleets").select("name, mc_dot_number, net_terms_days, status").eq("id", fleetId).maybeSingle();
  return data ? { name: data.name, tax_number: data.mc_dot_number, net_terms_days: data.net_terms_days, status: data.status } : null;
}

const JOB_COLS =
  "id, fleet_id, driver_id, status, category, subcategory, description, request_type, price_range_min, price_range_max, range_comment, range_accepted_at, range_approved_by, range_decided_at, quote_approved_by, quote_decided_at, tow_approved_by, tow_decided_at, cancel_reason, cancelled_by, fleet_decision_reason, fleet_pending_since, fleet_escalated_at, created_at, vehicles(plate)";

export async function getFleetData(fleetId: string): Promise<FleetData> {
  if (!isSupabaseConfigured()) {
    const jobs = db.jobs
      .filter((job) => job.fleet_id === fleetId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const jobIds = new Set(jobs.map((job) => job.id));
    const roster = db.fleet_drivers.filter((row) => row.fleet_id === fleetId);
    return {
      fleet: await getFleetInfo(fleetId),
      jobs,
      quotes: db.quotes.filter((quote) => jobIds.has(quote.job_id)),
      roster,
      names: Object.fromEntries(
        db.profiles.filter((profile) => profile.fleet_id === fleetId).map((profile) => [profile.id, profile.full_name])
      ),
      invites: isPublicDemoBuild() ? [] : db.fleet_invites.filter((invite) => invite.fleet_id === fleetId),
      invoices: db.fleet_invoices.filter((i) => i.fleet_id === fleetId),
      trucks: db.trucks.filter((t) => t.fleet_id === fleetId),
      // Demo: the demo trucks stand in as read-only vehicles.
      vehicles: db.trucks.filter((t) => t.fleet_id === fleetId).map((t) => ({
        id: t.id, plate: t.plate, truck_type: "—", make: null, model: t.model ?? null, year: null,
        depot_id: null, depot_name: null, depot_address: null, destination: null, assigned_driver_id: t.driver_id, archived_at: null,
      })),
      depots: [],
      vehiclesError: false,
    };
  }
  const supabase = await createClient();
  const [fleet, jobsRes, rosterRes, invitesRes, invoicesRes, vehiclesRes, depotsRes] = await Promise.all([
    getFleetInfo(fleetId),
    supabase.from("jobs").select(JOB_COLS).eq("fleet_id", fleetId).order("created_at", { ascending: false }),
    supabase.from("fleet_drivers").select("driver_id, profiles(full_name, email)").eq("fleet_id", fleetId),
    supabase.from("fleet_invites").select("id, fleet_id, token, created_at, expires_at, used_by, used_at").eq("fleet_id", fleetId).order("created_at", { ascending: false }),
    supabase.from("fleet_invoices").select("id, fleet_id, amount, status, issued_at, due_at").eq("fleet_id", fleetId).order("issued_at", { ascending: false }),
    supabase.from("fleet_vehicles").select("*").eq("fleet_id", fleetId).order("plate"),
    supabase.from("fleet_depots").select("id, name, address, latitude, longitude").eq("fleet_id", fleetId).order("name"),
  ]);
  for (const r of [vehiclesRes, depotsRes]) if (r.error) console.error("fleet vehicles load:", r.error.code);
  const depots = (depotsRes.data ?? []) as FleetDepot[];
  const depotOf = new Map(depots.map((d) => [d.id, d]));
  // select("*") so the page keeps working if it is deployed before migration 20261217234500.
  const vehicleRows = vehiclesRes.data ?? [];
  const vehicles: FleetVehicle[] = vehicleRows.map((v) => ({
    id: v.id, plate: v.plate, truck_type: v.truck_type, make: v.make, model: v.model, year: v.year, depot_id: v.depot_id,
    destination: v.destination ?? null, assigned_driver_id: v.assigned_driver_id, archived_at: v.archived_at,
    depot_name: depotOf.get(v.depot_id ?? "")?.name ?? null, depot_address: depotOf.get(v.depot_id ?? "")?.address ?? null,
  }));
  const trucks: TruckRow[] = vehicleRows
    .filter((v) => !v.archived_at && v.last_seen_at)
    .map((v) => ({
      id: v.id, fleet_id: fleetId, plate: v.plate, driver_id: v.assigned_driver_id, lat: Number(v.last_lat), lng: Number(v.last_lng),
      last_seen_at: v.last_seen_at, motion: v.last_motion, place: v.last_place ?? "—", model: [v.make, v.model].filter(Boolean).join(" ") || undefined,
    }));
  // Plate: the vehicle saved on the job (20261217210000); older jobs without one fall back to the driver's current fleet truck.
  const plateOf = new Map(vehicles.filter((v) => v.assigned_driver_id).map((v) => [v.assigned_driver_id, v.plate]));
  // Columns with no real source yet: free-text location, provider name.
  const jobs = (jobsRes.data ?? []).map(({ vehicles: jobVehicle, ...j }) => ({
    ...j,
    truck_plate: (jobVehicle as unknown as { plate: string | null } | null)?.plate ?? plateOf.get(j.driver_id) ?? null,
    location: null, provider_name: null,
  })) as unknown as JobRow[];
  const jobIds = jobs.map((j) => j.id);
  const { data: quotes } = jobIds.length
    ? await supabase.from("quotes").select("id, job_id, total, status").in("job_id", jobIds)
    : { data: [] };
  const roster = rosterRes.data ?? [];
  const names: Record<string, string | null> = {};
  for (const r of roster) {
    const p = r.profiles as unknown as { full_name: string | null; email: string | null } | null;
    names[r.driver_id] = p?.full_name ?? p?.email ?? null;
  }
  return {
    fleet,
    jobs,
    quotes: (quotes ?? []) as QuoteRow[],
    roster,
    names,
    invites: (invitesRes.data ?? []) as FleetInviteRow[],
    invoices: (invoicesRes.data ?? []) as FleetInvoiceRow[],
    trucks,
    vehicles,
    depots,
    vehiclesError: !!(vehiclesRes.error || depotsRes.error),
  };
}

export async function getEscalatedJobIds(fleetId: string): Promise<string[]> {
  if (!isSupabaseConfigured()) {
    return db.jobs.filter((j) => j.fleet_id === fleetId && j.fleet_escalated_at && PENDING_STATUSES.includes(j.status)).map((j) => j.id);
  }
  const supabase = await createClient();
  const { data } = await supabase
    .from("jobs")
    .select("id")
    .eq("fleet_id", fleetId)
    .in("status", PENDING_STATUSES)
    .not("fleet_escalated_at", "is", null);
  return (data ?? []).map((j) => j.id);
}

type Gate = "range" | "quote" | "tow";

/** Approve a job at the gate its current status sits at (real mode: rpc_fleet_decide_job checks role + fleet). */
export async function approveJob(jobId: string, status: string, gate: Gate, managerId: string, fleetId: string) {
  if (isPublicDemoBuild()) throw new Error("Fleet changes are disabled in the public demo.");
  const nowIso = new Date().toISOString();
  if (!isSupabaseConfigured()) {
    const job = db.jobs.find((j) => j.id === jobId);
    if (!job || job.fleet_id !== fleetId || job.status !== status) return;
    if (gate === "range") {
      Object.assign(job, { status: "range_accepted", range_accepted_at: nowIso, range_approved_by: managerId, range_decided_at: nowIso });
    } else if (gate === "quote") {
      Object.assign(job, { status: "accepted", quote_approved_by: managerId, quote_decided_at: nowIso });
    } else {
      Object.assign(job, { status: "accepted", tow_approved_by: managerId, tow_decided_at: nowIso });
    }
    if (gate !== "range") {
      const quote = db.quotes.filter((q) => q.job_id === jobId && q.status === "pending").at(-1);
      if (quote) quote.status = "accepted";
    }
    return;
  }
  // One transaction in the DB (migration 0028): status change, quote accept, tow dispatch. Stale click = no-op (false).
  const { error } = await (await createClient()).rpc("rpc_fleet_decide_job", { p_job_id: jobId, p_decision: "approve", p_reason: "" });
  if (error) throw error;
}

export async function declineJob(jobId: string, reason: string, fleetId: string) {
  if (isPublicDemoBuild()) throw new Error("Fleet changes are disabled in the public demo.");
  const r = reason.trim() || null;
  const patch = { status: "cancelled", cancel_reason: r, cancelled_by: "fleet_manager", fleet_decision_reason: r };
  if (!isSupabaseConfigured()) {
    const job = db.jobs.find((j) => j.id === jobId);
    if (job && job.fleet_id === fleetId && PENDING_STATUSES.includes(job.status)) Object.assign(job, patch);
    return;
  }
  const { error } = await (await createClient()).rpc("rpc_fleet_decide_job", { p_job_id: jobId, p_decision: "decline", p_reason: r ?? "" });
  if (error) throw error;
}

export async function createInvite(fleetId: string) {
  if (isPublicDemoBuild()) throw new Error("Fleet changes are disabled in the public demo.");
  if (!isSupabaseConfigured()) {
    const now = new Date();
    db.fleet_invites.unshift({
      id: newId("invite"),
      fleet_id: fleetId,
      token: crypto.randomUUID().replace(/-/g, ""),
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      used_by: null,
      used_at: null,
    });
    return;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_fleet_invite");
  if (error) throw error;
}

function vehicleError(e: { code?: string; message?: string }): VehicleResult {
  console.error("fleet vehicle write:", e.code);
  if (e.code === "23505") return { code: /assigned_driver_id_key/.test(e.message ?? "") ? "driverTaken" : "duplicatePlate" };
  return { code: e.code === "42501" ? "notAllowed" : "failed" };
}

/** Add vehicles (one or many) through the all-or-nothing rpc. Rows are already re-validated by the action. */
export async function importVehicles(rows: FleetTruckCsvRow[]): Promise<VehicleResult> {
  if (isPublicDemoBuild() || !isSupabaseConfigured()) return { code: "notAllowed" };
  const { error } = await (await createClient()).rpc("import_fleet_vehicles", { p_rows: rows });
  return error ? vehicleError(error) : { code: "ok", count: rows.length };
}

/** Edit / assign / archive / restore. RLS blocks silently (zero rows), so empty = failure. */
export async function updateVehicle(fleetId: string, id: string, patch: VehiclePatch): Promise<VehicleResult> {
  if (isPublicDemoBuild() || !isSupabaseConfigured()) return { code: "notAllowed" };
  const { data, error } = await (await createClient()).from("fleet_vehicles").update(patch).eq("id", id).eq("fleet_id", fleetId).select("id");
  if (error) return vehicleError(error);
  return data?.length ? { code: "ok" } : { code: "notAllowed" };
}
