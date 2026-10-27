import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./constants";

// Demo mode — the session is just the signed-in profile id in a cookie.
// Not secure (anyone can set it); fine for a local demo, nothing else.
export async function getSessionUserId(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSessionUserId(id: string) {
  (await cookies()).set(SESSION_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/" });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
