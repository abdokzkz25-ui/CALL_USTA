// Run: npx tsx src/lib/agents/routes.test.ts  (demo mode: no Supabase env, memory store)
import assert from "node:assert/strict";

process.env.AGENTS_ENABLED = "true";
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
(process.env as Record<string, string>).NODE_ENV = "development";

(async () => {
  const { getStore } = await import("./runLog");
  const { DEMO_USER_ID } = await import("./guard");
  const { POST: intake } = await import("@/app/api/agents/intake/route");
  const { POST: decision } = await import("@/app/api/agents/runs/[id]/decision/route");
  const store = getStore();
  const json = (b: object) => new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });

  // oversized body -> 413 before anything else; oversized text -> fallback too_long (1 rate-limit hit)
  const big = new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", "content-length": "3000001" }, body: "{}" });
  assert.equal((await intake(big)).status, 413);
  const long = await intake(json({ text: "a".repeat(5000) }));
  assert.deepEqual(await long.json(), { status: "fallback", reason: "too_long" });
  const badJson = await intake(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: "{nope" }));
  assert.equal(badJson.status, 400);
  const badForm = await intake(new Request("http://x/api", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=x" }, body: "garbage" }));
  assert.equal(badForm.status, 400);

  // language validation, client duration is only a claim
  const { safeLang, audioSeconds, gate, gateResponse } = await import("./limits");
  assert.equal(safeLang("en-US"), "en-US");
  assert.equal(safeLang("../../etc"), "tr");
  assert.equal(safeLang("<script>"), "tr");
  assert.equal(safeLang(undefined), "tr");
  assert.ok(audioSeconds(0, 1_600_000) >= 100, "durationSec 0 falls back to size estimate");
  assert.equal(audioSeconds(12, 1_600_000), 12);

  // store failure -> 503 fallback unavailable (fail closed)
  const broken = await gate(() => { throw new Error("boom"); }, "u", "intake", 5);
  assert.equal(broken, "unavailable");
  const r503 = gateResponse("unavailable");
  assert.equal(r503.status, 503);
  assert.deepEqual(await r503.json(), { status: "fallback", reason: "unavailable" });

  // quota used up -> 200 fallback, no model call
  for (let i = 0; i < 20; i++) await store.consumeQuota(DEMO_USER_ID, "intake", 0);
  const q = await intake(json({ text: "aracim calismiyor" }));
  assert.equal(q.status, 200);
  assert.deepEqual(await q.json(), { status: "fallback", reason: "quota" });

  // rate limit exceeded -> 429 fallback
  for (let i = 0; i < 5; i++) await store.rateLimit(DEMO_USER_ID, "intake", 60, 5);
  const r = await intake(json({ text: "x" }));
  assert.equal(r.status, 429);
  assert.deepEqual(await r.json(), { status: "fallback", reason: "rate_limit" });

  // decision on another user's run -> 404; on own run -> 204
  const base = { agent: "intake" as const, jobId: null, inputKind: "text" as const, transcript: "", language: "tr", model: "", outputJson: null, flags: [], latencyMs: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, status: "ok" as const };
  const other = await store.log({ ...base, userId: "someone-else" });
  const mine = await store.log({ ...base, userId: DEMO_USER_ID });
  const call = (id: string) => decision(json({ decision: "confirmed" }), { params: Promise.resolve({ id }) });
  assert.equal((await call(other.id)).status, 404);
  assert.equal((await call(mine.id)).status, 204);

  // global daily cap reached -> same fallback quota, for intake and transcribe
  process.env.AGENT_GLOBAL_DAILY_USD = "1";
  assert.equal(await store.spentTodayUsd(), 0);
  await store.log({ ...base, userId: "someone-else", costUsd: 1 });
  assert.equal(await store.spentTodayUsd(), 1);
  const { POST: transcribe } = await import("@/app/api/agents/transcribe/route");
  const fresh = (await import("./runLog")).createMemoryStore();
  assert.equal(await gate(() => fresh, "u", "intake", 5), "ok");
  for (const route of [intake, transcribe]) {
    const c = await route(json({ text: "aracim calismiyor" }));
    assert.equal(c.status, 200);
    assert.deepEqual(await c.json(), { status: "fallback", reason: "quota" });
  }
  console.log("routes: all passed");
})();
