"use server";

import { redirect } from "next/navigation";
import { clearSession } from "@/lib/demo/session";

export async function signOut() {
  await clearSession();
  redirect("/login");
}
