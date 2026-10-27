"use server";

import { revalidatePath } from "next/cache";
import { db, newId } from "@/lib/demo/db";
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

const PENDING_STATUSES = ["range_pending_fleet_approval", "fleet_approval_pending", "tow_pending_fleet_approval"];

/** Only jobs belonging to the caller's own fleet — the demo-mode stand-in
 * for the RLS policies that scoped this in Supabase. */
async function fleetManager() {
  const profile = await getProfile();
  return profile?.role === "fleet_manager" && profile.fleet_id ? profile : null;
}

async function ownFleetJob(jobId: string) {
  const profile = await fleetManager();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!profile || !job || job.fleet_id !== profile.fleet_id) return null;
  return { profile, job };
}

export async function approveFleetJob(jobId: string, status: string) {
  const gate = gateFor(status);
  const found = await ownFleetJob(jobId);
  if (!gate || !found || found.job.status !== status) return;
  const { profile, job } = found;
  const nowIso = new Date().toISOString();

  if (gate === "range") {
    // Approving the range clears the mechanic to travel — the firm-price
    // gate still comes later, once they've assessed on-site.
    Object.assign(job, { status: "range_accepted", range_accepted_at: nowIso, range_approved_by: profile.id, range_decided_at: nowIso });
  } else if (gate === "quote") {
    Object.assign(job, { status: "accepted", quote_approved_by: profile.id, quote_decided_at: nowIso });
  } else {
    Object.assign(job, { status: "accepted", tow_approved_by: profile.id, tow_decided_at: nowIso });
  }
  if (gate !== "range") {
    const quote = db.quotes.filter((q) => q.job_id === jobId && q.status === "pending").at(-1);
    if (quote) quote.status = "accepted";
  }
  revalidatePath("/fleet");
}

export async function generateFleetInvite() {
  const profile = await fleetManager();
  if (!profile?.fleet_id) return;
  const now = new Date();
  db.fleet_invites.unshift({
    id: newId("invite"),
    fleet_id: profile.fleet_id,
    token: crypto.randomUUID().replace(/-/g, ""),
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    used_by: null,
    used_at: null,
  });
  revalidatePath("/fleet");
}

export async function declineFleetJob(jobId: string, reason: string) {
  const found = await ownFleetJob(jobId);
  if (!found || !PENDING_STATUSES.includes(found.job.status)) return;
  // §13.3 — the driver sees this reason verbatim; a blank reason still
  // records *that* a fleet manager declined.
  Object.assign(found.job, {
    status: "cancelled",
    cancel_reason: reason.trim() || null,
    cancelled_by: "fleet_manager",
    fleet_decision_reason: reason.trim() || null,
  });
  revalidatePath("/fleet");
}

/** Polled by EscalationAlert — ids of this fleet's pending jobs whose
 * driver pressed "notify again" (§23). */
export async function getEscalatedJobIds(): Promise<string[]> {
  const profile = await fleetManager();
  if (!profile?.fleet_id) return [];
  return db.jobs
    .filter((j) => j.fleet_id === profile.fleet_id && j.fleet_escalated_at && PENDING_STATUSES.includes(j.status))
    .map((j) => j.id);
}
