"use server";

import { redirect } from "next/navigation";
import { clearSession } from "@/lib/demo/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  if (isSupabaseConfigured()) await (await createClient()).auth.signOut();
  else await clearSession();
  redirect("/login");
}
