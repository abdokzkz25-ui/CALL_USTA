"use server";

import { revalidatePath } from "next/cache";
import { approveJob, createInvite, declineJob, getEscalatedJobIds as escalatedIds, importVehicles, updateVehicle, type VehiclePatch, type VehicleResult } from "@/lib/data/fleet";
import { MAX_FLEET_CSV_BYTES, parseFleetTruckCsv } from "@/lib/data/fleet-csv";
import { getProfile } from "@/lib/auth/profile";

// The three real gates a fleet manager decides
// (docs/callusta-complete-job-workflow.md §13):
//   'range_proposed'/'range_pending_fleet_approval' — before the mechanic travels
//   'quoted'/'fleet_approval_pending'               — the firm repair price
//   'tow_pending_fleet_approval'                    — the firm tow price
// Each gate has its own approved-by/decided-at audit column, so the trail
// shows which specific gate a fleet manager actually cleared.

type Gate = "range" | "quote" | "tow";

function gateFor(status: string): Gate | null {
  if (status === "range_proposed" || status === "range_pending_fleet_approval") return "range";
  if (status === "quoted" || status === "fleet_approval_pending") return "quote";
  if (status === "tow_pending_fleet_approval") return "tow";
  return null;
}

/** Caller must be a fleet manager with a fleet; RLS (real) / fleet_id filters (demo) scope the rest. */
async function fleetManager() {
  const profile = await getProfile();
  return profile?.role === "fleet_manager" && profile.fleet_id ? profile : null;
}

export async function approveFleetJob(jobId: string, status: string) {
  const gate = gateFor(status);
  const profile = await fleetManager();
  if (!gate || !profile?.fleet_id) return;
  await approveJob(jobId, status, gate, profile.id, profile.fleet_id);
  revalidatePath("/fleet");
}

export async function generateFleetInvite() {
  const profile = await fleetManager();
  if (!profile?.fleet_id) return;
  await createInvite(profile.fleet_id);
  revalidatePath("/fleet");
}

// §13.3 — the driver sees this reason verbatim; a blank reason still
// records *that* a fleet manager declined.
export async function declineFleetJob(jobId: string, reason: string) {
  const profile = await fleetManager();
  if (!profile?.fleet_id) return;
  await declineJob(jobId, reason, profile.fleet_id);
  revalidatePath("/fleet");
}

/** Polled by EscalationAlert — ids of this fleet's pending jobs whose
 * driver pressed "notify again" (§23). */
export async function getEscalatedJobIds(): Promise<string[]> {
  const profile = await fleetManager();
  return profile?.fleet_id ? escalatedIds(profile.fleet_id) : [];
}

// ---- Vehicles. Everything is re-validated here with the CSV parser's rules; client input is never trusted.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS = ["plate", "truck_type", "make", "model", "year", "depot_name", "depot_address", "depot_latitude", "depot_longitude", "destination"] as const;
const bad: VehicleResult = { code: "failed" };
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** Rows go back through parseFleetTruckCsv, so manual add, edit and upload share one rule set. */
function validRows(input: unknown) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 500) return null;
  const cells = input.map((r) => FIELDS.map((f) => (r && typeof r === "object" ? (r as Record<string, unknown>)[f] : "") ?? ""));
  if (cells.some((row) => row.some((c) => typeof c === "object" || /[\r\n]/.test(String(c))))) return null;
  const csv = [FIELDS.join(","), ...cells.map((row) => row.map(csvCell).join(","))].join("\n");
  if (csv.length > MAX_FLEET_CSV_BYTES) return null;
  const parsed = parseFleetTruckCsv(csv);
  return parsed.error ? null : parsed.rows;
}

export async function addFleetVehicles(input: unknown): Promise<VehicleResult> {
  const profile = await fleetManager();
  const rows = validRows(input);
  if (!profile?.fleet_id) return { code: "notAllowed" };
  if (!rows) return bad;
  const res = await importVehicles(rows);
  if (res.code === "ok") revalidatePath("/fleet");
  return res;
}

export async function updateFleetVehicle(id: string, op: unknown): Promise<VehicleResult> {
  const profile = await fleetManager();
  if (!profile?.fleet_id) return { code: "notAllowed" };
  const o = (op && typeof op === "object" ? op : {}) as Record<string, unknown>;
  if (!UUID.test(id)) return bad;
  let patch: VehiclePatch | null = null;
  if (o.kind === "assign") {
    if (o.driverId !== null && !(typeof o.driverId === "string" && UUID.test(o.driverId))) return bad;
    patch = { assigned_driver_id: o.driverId as string | null };
  } else if (o.kind === "archive") {
    patch = { archived_at: new Date().toISOString(), assigned_driver_id: null };
  } else if (o.kind === "restore") {
    patch = { archived_at: null };
  } else if (o.kind === "edit") {
    if (typeof o.depotId !== "string" || !UUID.test(o.depotId)) return bad;
    // Validate the text fields with a placeholder depot.
    const r = validRows([{ ...(o.fields as object), depot_name: "x", depot_address: "x", depot_latitude: 0, depot_longitude: 0 }])?.[0];
    if (!r) return bad;
    patch = { depot_id: o.depotId, plate: r.plate, truck_type: r.truck_type, make: r.make, model: r.model, year: r.year, destination: r.destination };
  }
  if (!patch) return bad;
  const res = await updateVehicle(profile.fleet_id, id, patch);
  if (res.code === "ok") revalidatePath("/fleet");
  return res;
}
