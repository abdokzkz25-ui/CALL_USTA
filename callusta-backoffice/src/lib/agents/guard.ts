export type GuardResult = { ok: true; userId: string } | { ok: false; status: 401 | 503; reason: string };

// Fixed user for local demo (no Supabase configured, never in production).
export const DEMO_USER_ID = "00000000-0000-0000-0000-00000000de40";

/** Gate for /api/agents/*: flag on, then `Authorization: Bearer <Supabase access token>`
 * verified against Supabase Auth. Returns the user id. */
export async function checkGuard(headers: Headers, env: NodeJS.ProcessEnv = process.env): Promise<GuardResult> {
  if (env.AGENTS_ENABLED !== "true") return { ok: false, status: 503, reason: "disabled" };
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    return env.NODE_ENV === "production"
      ? { ok: false, status: 503, reason: "not_configured" }
      : { ok: true, userId: DEMO_USER_ID };
  }
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anon) return { ok: false, status: 503, reason: "not_configured" };
  const auth = headers.get("authorization") ?? "";
  if (!/^Bearer \S+$/i.test(auth)) return { ok: false, status: 401, reason: "unauthorized" };
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { ok: false, status: 401, reason: "unauthorized" };
    const u = await res.json();
    // Anonymous sign-ins would multiply the per-user quota.
    return typeof u?.id === "string" && u.id && !u.is_anonymous ? { ok: true, userId: u.id } : { ok: false, status: 401, reason: "unauthorized" };
  } catch {
    return { ok: false, status: 503, reason: "auth_unavailable" };
  }
}
