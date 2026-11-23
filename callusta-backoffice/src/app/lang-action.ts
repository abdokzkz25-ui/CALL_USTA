"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLang } from "./landing-i18n";

/** Remembers the chosen language for a year, then reloads in it. `next` lets
 * signed-in pages return to themselves; only same-site paths are honoured. */
export async function setLang(formData: FormData) {
  const lang = formData.get("lang");
  if (!isLang(lang)) redirect("/");
  (await cookies()).set("uc_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const next = formData.get("next");
  if (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) redirect(next);
  redirect(`/?lang=${lang}`);
}
