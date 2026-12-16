// Run: npx tsx src/lib/agents/guard.test.ts
import assert from "node:assert/strict";
import { checkGuard, DEMO_USER_ID } from "./guard";

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
const cfg = env({ AGENTS_ENABLED: "true", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", NODE_ENV: "production" });
const h = (token?: string) => new Headers(token ? { authorization: `Bearer ${token}` } : {});

const calls: { url: string; init: RequestInit }[] = [];
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url, init });
  const bearer = (init.headers as Record<string, string>).Authorization;
  if (bearer === "Bearer anon") return Response.json({ id: "anon-1", is_anonymous: true });
  return bearer === "Bearer good" ? Response.json({ id: "user-1" }) : new Response("{}", { status: 401 });
}) as typeof fetch;

(async () => {
  assert.deepEqual(await checkGuard(h("good"), env({ NODE_ENV: "development" })), { ok: false, status: 503, reason: "disabled" });
  assert.deepEqual(await checkGuard(h(), cfg), { ok: false, status: 401, reason: "unauthorized" });
  assert.equal(calls.length, 0, "no header: Supabase not called");
  assert.deepEqual(await checkGuard(h("bad"), cfg), { ok: false, status: 401, reason: "unauthorized" });
  assert.deepEqual(await checkGuard(h("anon"), cfg), { ok: false, status: 401, reason: "unauthorized" });
  assert.deepEqual(await checkGuard(h("good"), cfg), { ok: true, userId: "user-1" });
  assert.equal(calls.at(-1)!.url, "https://x.supabase.co/auth/v1/user");
  assert.equal((calls.at(-1)!.init.headers as Record<string, string>).apikey, "anon");
  assert.deepEqual(await checkGuard(h("good"), env({ AGENTS_ENABLED: "true", NODE_ENV: "production" })), { ok: false, status: 503, reason: "not_configured" });
  assert.deepEqual(await checkGuard(h(), env({ AGENTS_ENABLED: "true", NODE_ENV: "development" })), { ok: true, userId: DEMO_USER_ID });
  console.log("guard: all passed");
})();
