import { db } from "@/lib/demo/db";
import { getSessionUserId } from "@/lib/demo/session";

export type Role = "driver" | "mechanic" | "fleet_manager" | "support_agent" | "admin";

export type Profile = {
  id: string;
  role: Role;
  full_name: string | null;
  email: string | null;
  fleet_id: string | null;
};

/**
 * Server-side: the signed-in user's profile row, or null if not signed in
 * (proxy.ts already redirects that case to /login before this ever runs
 * inside /fleet, but callers outside that tree should still handle null).
 */
export async function getProfile(): Promise<Profile | null> {
  const userId = await getSessionUserId();
  const row = db.profiles.find((p) => p.id === userId);
  if (!row) return null;
  return { id: row.id, role: row.role, full_name: row.full_name, email: row.email, fleet_id: row.fleet_id };
}
