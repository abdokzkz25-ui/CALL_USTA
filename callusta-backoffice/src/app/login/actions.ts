"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/demo/db";
import { setSessionUserId } from "@/lib/demo/session";
import { roleHome } from "@/lib/auth/role-home";

export async function signIn(_prevState: { error: string | null }, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const profile = db.profiles.find((p) => p.email.toLowerCase() === email);
  if (!profile || profile.password !== password) {
    return { error: "E-posta veya şifre hatalı." };
  }

  await setSessionUserId(profile.id);
  redirect(roleHome(profile.role, profile.fleet_id));
}
