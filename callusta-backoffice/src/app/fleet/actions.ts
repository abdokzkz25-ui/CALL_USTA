"use server";

import { revalidatePath } from "next/cache";
import { approveJob, createInvite, declineJob, getEscalatedJobIds as escalatedIds } from "@/lib/data/fleet";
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
