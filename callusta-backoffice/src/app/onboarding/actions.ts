"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth/profile";
import { roleHome } from "@/lib/auth/role-home";

// set_initial_role() (0025) enforces once-only and the allowed roles in the DB.
export async function chooseRole(formData: FormData) {
  const { error } = await (await createClient()).rpc("set_initial_role", { p_role: String(formData.get("role") ?? "") });
  if (error) redirect("/onboarding/role?error=1");
  const profile = await getProfile();
  redirect(profile ? roleHome(profile.role) : "/login");
}
