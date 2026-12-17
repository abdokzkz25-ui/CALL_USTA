import { db, newId, type FleetDriverRow, type FleetInviteRow, type FleetInvoiceRow, type JobRow, type QuoteRow, type TruckRow } from "@/lib/demo/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

// Fleet dashboard data. Real mode = the per-request server client (user JWT,
// RLS scopes everything to the manager's own fleet); demo mode = in-memory db.
// Never the service role.

export type FleetInfo = { name: string; tax_number: string | null; net_terms_days: number };
export type FleetData = {
  fleet: FleetInfo | null;
  jobs: JobRow[]; // newest first
  quotes: QuoteRow[];
  roster: Pick<FleetDriverRow, "driver_id">[];
  names: Record<string, string | null>; // profile id -> full name
  invites: FleetInviteRow[];
  invoices: FleetInvoiceRow[];
  trucks: TruckRow[];
};

const PENDING_STATUSES = ["range_pending_fleet_approval", "fleet_approval_pending", "tow_pending_fleet_approval"];

export async function getFleetInfo(fleetId: string): Promise<FleetInfo | null> {
  if (!isSupabaseConfigured()) {
    const f = db.fleets.find((x) => x.id === fleetId);
    return f ? { name: f.name, tax_number: f.tax_number, net_terms_days: f.net_terms_days } : null;
  }
  const supabase = await createClient();
  const { data } = await supabase.from("fleets").select("name, mc_dot_number, net_terms_days").eq("id", fleetId).maybeSingle();
  return data ? { name: data.name, tax_number: data.mc_dot_number, net_terms_days: data.net_terms_days } : null;
}

const JOB_COLS =
  "id, fleet_id, driver_id, status, category, subcategory, description, request_type, price_range_min, price_range_max, range_comment, range_accepted_at, range_approved_by, range_decided_at, quote_approved_by, quote_decided_at, tow_approved_by, tow_decided_at, cancel_reason, cancelled_by, fleet_decision_reason, fleet_pending_since, fleet_escalated_at, created_at, vehicles(plate)";

export async function getFleetData(fleetId: string): Promise<FleetData> {
  if (!isSupabaseConfigured()) {
    return {
      fleet: await getFleetInfo(fleetId),
      jobs: db.jobs.filter((j) => j.fleet_id === fleetId).sort((x, y) => y.created_at.localeCompare(x.created_at)),
      quotes: db.quotes,
      roster: db.fleet_drivers.filter((r) => r.fleet_id === fleetId),
      names: Object.fromEntries(db.profiles.map((p) => [p.id, p.full_name])),
      invites: db.fleet_invites.filter((i) => i.fleet_id === fleetId),
      invoices: db.fleet_invoices.filter((i) => i.fleet_id === fleetId),
      trucks: db.trucks.filter((t) => t.fleet_id === fleetId),
    };
  }
  const supabase = await createClient();
  const [fleet, jobsRes, rosterRes, invitesRes, invoicesRes] = await Promise.all([
    getFleetInfo(fleetId),
    supabase.from("jobs").select(JOB_COLS).eq("fleet_id", fleetId).order("created_at", { ascending: false }),
    supabase.from("fleet_drivers").select("driver_id, profiles(full_name, email)").eq("fleet_id", fleetId),
    supabase.from("fleet_invites").select("id, fleet_id, token, created_at, expires_at, used_by, used_at").eq("fleet_id", fleetId).order("created_at", { ascending: false }),
    supabase.from("fleet_invoices").select("id, fleet_id, amount, status, issued_at, due_at").eq("fleet_id", fleetId).order("issued_at", { ascending: false }),
  ]);
  // Columns with no real source yet (see report): free-text location, provider name.
  const jobs = (jobsRes.data ?? []).map(({ vehicles, ...j }) => ({
    ...j, truck_plate: (vehicles as unknown as { plate: string | null } | null)?.plate ?? null, location: null, provider_name: null,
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
    // ponytail: no table holds truck positions (no location pings), so the map is an empty state.
    trucks: [],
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
