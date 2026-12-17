import { db } from "@/lib/demo/db";
import { getSessionUserId } from "@/lib/demo/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type Role = "driver" | "mechanic" | "towing_company" | "fleet_manager" | "support_agent" | "admin";

export type Profile = {
  id: string;
  role: Role;
  full_name: string | null;
  email: string | null;
  fleet_id: string | null;
  role_chosen: boolean;
  account_status: "active" | "suspended";
  anonymized_at: string | null;
};

/**
 * Server-side: the signed-in user's profile row, or null if not signed in
 * (proxy.ts already redirects that case to /login before this ever runs
 * inside /fleet, but callers outside that tree should still handle null).
 */
export async function getProfile(): Promise<Profile | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase
      .from("profiles")
      .select("id, role, full_name, email, fleet_id, role_chosen, account_status, anonymized_at")
      .eq("id", user.id)
      .single();
    return (data as Profile) ?? null;
  }
  const userId = await getSessionUserId();
  const row = db.profiles.find((p) => p.id === userId);
  if (!row) return null;
  return { id: row.id, role: row.role, full_name: row.full_name, email: row.email, fleet_id: row.fleet_id, role_chosen: true, account_status: "active", anonymized_at: null };
}
