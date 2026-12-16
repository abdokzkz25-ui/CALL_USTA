import { cookies } from "next/headers";
import { assertDemoAllowed } from "@/lib/supabase/config";
import { SESSION_COOKIE } from "./constants";

// Demo mode — the session is just the signed-in profile id in a cookie.
// Not secure (anyone can set it); fine for a local demo, nothing else.
export async function getSessionUserId(): Promise<string | null> {
  assertDemoAllowed();
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSessionUserId(id: string) {
  assertDemoAllowed();
  (await cookies()).set(SESSION_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
