"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLang } from "./landing-i18n";

/** Remembers the landing-page language for a year, then reloads in it. */
export async function setLang(formData: FormData) {
  const lang = formData.get("lang");
  if (!isLang(lang)) redirect("/");
  (await cookies()).set("uc_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  redirect(`/?lang=${lang}`);
}
