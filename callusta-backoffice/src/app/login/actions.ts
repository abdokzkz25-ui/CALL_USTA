"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/demo/db";
import { setSessionUserId } from "@/lib/demo/session";
import { roleHome } from "@/lib/auth/role-home";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

export async function signIn(_prevState: { error: string | null }, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const profile = db.profiles.find((p) => p.email.toLowerCase() === email);
  if (!profile || profile.password !== password) {
    return { error: AUTH_DICT[await getLang()].login.error };
  }

  await setSessionUserId(profile.id);
  redirect(roleHome(profile.role));
}
