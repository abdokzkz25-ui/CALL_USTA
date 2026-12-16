import { addLead } from "@/lib/demo/db";
import { getProfile } from "@/lib/auth/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type AccountRequest = {
  type: "bireysel" | "esnaf" | "filo" | "usta";
  name: string;
  phone: string;
  company: string;
  extra: string;
};

/**
 * Stores the request: demo lead store without Supabase, else the
 * submit_account_request RPC (0027; RLS table, rate-limited, anon-callable).
 * Returns false on failure.
 */
export async function submitAccountRequest(req: AccountRequest): Promise<boolean> {
  if (!isSupabaseConfigured()) {
    addLead(req);
    return true;
  }
  const { error } = await (await createClient()).rpc("submit_account_request", {
    p_type: req.type, p_name: req.name, p_phone: req.phone, p_company: req.company, p_extra: req.extra,
  });
  if (error) console.error("submit_account_request rpc failed", error.code);
  return !error;
}

/**
 * Real mode, fleet request from a signed-in plain driver: creates the pending
 * fleet through create_fleet_self_serve (0023/0026). Returns "skipped" when
 * not applicable (demo, signed out, other role), "ok", or "error".
 */
export async function createFleetForSignedInUser(req: AccountRequest): Promise<"skipped" | "ok" | "error"> {
  if (!isSupabaseConfigured()) return "skipped";
  const profile = await getProfile();
  if (!profile || profile.role !== "driver" || profile.fleet_id || !profile.email) return "skipped";
  const { error } = await (await createClient()).rpc("create_fleet_self_serve", {
    p_fleet_name: req.company,
    p_mc_dot_number: null,
    p_billing_contact_name: req.name,
    p_billing_contact_email: profile.email,
    p_payment_method_id: null,
  });
  if (error) console.error("create_fleet_self_serve rpc failed", error.code);
  return error ? "error" : "ok";
}
