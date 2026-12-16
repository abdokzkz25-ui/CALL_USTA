"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, siteUrl } from "@/lib/supabase/config";

// Reports success for every error except rate limiting (429), so it can't be used to probe which emails exist.
export async function requestReset(_prev: { ok: boolean; error: boolean }, formData: FormData) {
  if (!isSupabaseConfigured()) redirect("/login");
  const email = String(formData.get("email") ?? "").trim();
  let redirectTo: string;
  try {
    redirectTo = `${siteUrl()}/auth/callback?next=/reset-password`;
  } catch {
    return { ok: false, error: true };
  }
  const { error } = await (await createClient()).auth.resetPasswordForEmail(email, { redirectTo });
  return error?.status === 429 ? { ok: false, error: true } : { ok: true, error: false };
}
