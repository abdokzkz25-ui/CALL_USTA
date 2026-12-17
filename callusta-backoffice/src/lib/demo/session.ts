import { cookies } from "next/headers";
import { assertDemoAllowed } from "@/lib/supabase/config";
import { SESSION_COOKIE } from "./constants";
import {
  createDemoSessionToken,
  DEMO_SESSION_MAX_AGE_SECONDS,
  getDemoSessionSecret,
  readDemoSessionToken,
} from "./session-token";

export async function getSessionUserId(): Promise<string | null> {
  assertDemoAllowed();
  return readDemoSessionToken((await cookies()).get(SESSION_COOKIE)?.value, getDemoSessionSecret());
}

export async function setSessionUserId(id: string) {
  assertDemoAllowed();
  (await cookies()).set(SESSION_COOKIE, createDemoSessionToken(id, getDemoSessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEMO_SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
