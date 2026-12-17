"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/demo/db";
import { setSessionUserId } from "@/lib/demo/session";
import { getProfile } from "@/lib/auth/profile";
import { roleHome } from "@/lib/auth/role-home";
import { assertDemoAllowed, isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

export async function signIn(_prevState: { error: string | null }, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (isSupabaseConfigured()) {
    const { error } = await (await createClient()).auth.signInWithPassword({ email, password });
    if (error) return { error: AUTH_DICT[await getLang()].login.error };
    const profile = await getProfile();
    if (profile?.account_status === "suspended") {
      return { error: AUTH_DICT[await getLang()].login.suspended };
    }
    redirect(!profile || !profile.role_chosen ? "/onboarding/role" : roleHome(profile.role));
  }

  assertDemoAllowed();
  const profile = db.profiles.find((p) => p.email.toLowerCase() === email);
  if (!profile || profile.password !== password) {
    return { error: AUTH_DICT[await getLang()].login.error };
  }

  await setSessionUserId(profile.id);
  redirect(roleHome(profile.role));
}
