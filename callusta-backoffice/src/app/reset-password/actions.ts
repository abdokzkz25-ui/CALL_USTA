"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

// Reached with the recovery session that /auth/callback established.
export async function setPassword(_prev: { error: string | null }, formData: FormData) {
  const t = AUTH_DICT[await getLang()].resetPw;
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: t.tooShort };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (error) return { error: t.failed };
  redirect("/login");
}
