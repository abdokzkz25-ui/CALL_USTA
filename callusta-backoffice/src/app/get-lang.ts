import { cookies } from "next/headers";
import { isLang, type Lang } from "./landing-i18n";

/** Signed-in pages' language: the `uc_lang` cookie the landing switcher sets. */
export async function getLang(): Promise<Lang> {
  const saved = (await cookies()).get("uc_lang")?.value;
  return isLang(saved) ? saved : "tr";
}
