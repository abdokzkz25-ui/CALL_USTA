"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isPublicDemoBuild, isSupabaseConfigured, siteUrl } from "@/lib/supabase/config";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

// No role is sent: handle_new_user() creates a plain profile, and the user picks
// driver/mechanic/towing_company at /onboarding/role (set_initial_role).
export async function signUp(_prev: { error: string | null; success: boolean }, formData: FormData) {
  if (isPublicDemoBuild() || !isSupabaseConfigured()) redirect("/login");
  const t = AUTH_DICT[await getLang()].signup;
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: t.weak, success: false };
  let emailRedirectTo: string;
  try {
    emailRedirectTo = `${siteUrl()}/auth/callback`;
  } catch {
    return { error: t.error, success: false };
  }
  const { error } = await (await createClient()).auth.signUp({ email, password, options: { emailRedirectTo } });
  // Generic message: error.message could reveal whether an email is registered.
  if (error) return { error: error.code === "weak_password" ? t.weak : t.error, success: false };
  return { error: null, success: true };
}
