// Run: npx tsx src/lib/agents/runLog.test.ts
import assert from "node:assert/strict";
import { createMemoryStore, createPgStore, costUsd, type NewRun } from "./runLog";

const base: NewRun = {
  agent: "intake", userId: "u1", jobId: null, inputKind: "text",
  transcript: "x", language: "tr", model: "m", outputJson: null, flags: [],
  latencyMs: 1, inputTokens: 1, outputTokens: 1, costUsd: 0.5, status: "ok",
};

(async () => {
  // memory adapter
  const s = createMemoryStore();
  const r = await s.log(base);
  assert.ok(r.id);
  assert.equal(await s.setDecision("nope", "u1", "confirmed"), false);
  assert.equal(await s.setDecision(r.id, "u2", "confirmed"), false, "other user cannot decide");
  assert.equal(s.runs[0].humanDecision, null);
  assert.equal(await s.setDecision(r.id, "u1", "edited"), true);
  assert.equal(s.runs[0].humanDecision, "edited");

  s.runs.push({ ...base, id: "old31", humanDecision: null, createdAt: new Date(Date.now() - 86400_000 * 31) });
  await s.log(base);
  assert.equal(s.runs.some((x) => x.id === "old31"), false, "pruned after 30 days");

  for (let i = 0; i < 20; i++) assert.equal(await s.consumeQuota("u1", "intake", 0), true);
  assert.equal(await s.consumeQuota("u1", "intake", 0), false, "21st intake denied");
  assert.equal(await s.consumeQuota("u2", "intake", 0), true, "other user unaffected");
  assert.equal(await s.consumeQuota("u1", "transcribe", 0), true, "separate counter");

  for (let i = 0; i < 5; i++) assert.equal(await s.rateLimit("u1", "intake", 60, 5), true);
  assert.equal(await s.rateLimit("u1", "intake", 60, 5), false);
  assert.equal(await s.rateLimit("u2", "intake", 60, 5), true);

  // postgres adapter against a mocked fetch
  const seen: { url: string; method: string; body: string; auth: string }[] = [];
  let reply: () => Response = () => new Response(null, { status: 201 });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, method: init.method!, body: String(init.body), auth: (init.headers as Record<string, string>).Authorization });
    return reply();
  }) as typeof fetch;
  const pg = createPgStore("https://x.supabase.co", "svc");
  const run = await pg.log(base);
  assert.equal(seen[0].url, "https://x.supabase.co/rest/v1/agent_runs");
  assert.equal(seen[0].auth, "Bearer svc");
  const row = JSON.parse(seen[0].body);
  assert.equal(row.user_id, "u1");
  assert.equal(row.id, run.id);

  reply = () => Response.json([]);
  assert.equal(await pg.setDecision("a", "u2", "confirmed"), false);
  assert.match(seen.at(-1)!.url, /agent_runs\?id=eq\.a&user_id=eq\.u2/);
  reply = () => Response.json([{ id: "a" }]);
  assert.equal(await pg.setDecision("a", "u1", "confirmed"), true);

  reply = () => Response.json(false);
  assert.equal(await pg.consumeQuota("u1", "intake", 0.01), false);
  assert.equal(seen.at(-1)!.url, "https://x.supabase.co/rest/v1/rpc/rpc_consume_ai_quota");
  assert.deepEqual(JSON.parse(seen.at(-1)!.body), { p_uid: "u1", p_kind: "intake", p_cost: 0.01 });
  reply = () => Response.json(true);
  assert.equal(await pg.rateLimit("u1", "intake", 60, 5), true);
  assert.deepEqual(JSON.parse(seen.at(-1)!.body), { p_uid: "u1", p_key: "intake", p_window_seconds: 60, p_max: 5 });

  reply = () => Response.json(1.25);
  assert.equal(await pg.spentTodayUsd(), 1.25);
  assert.equal(seen.at(-1)!.url, "https://x.supabase.co/rest/v1/rpc/rpc_spent_today_usd");
  reply = () => new Response("x", { status: 500 });
  await assert.rejects(pg.spentTodayUsd());
  const m = createMemoryStore();
  await m.log(base);
  await m.log({ ...base, costUsd: 0.25 });
  assert.equal(await m.spentTodayUsd(), 0.75);

  assert.equal(costUsd("unknown-model", 1_000_000, 1_000_000), 20);
  assert.ok(costUsd("gpt-4.1-mini", 1_000_000, 0) > 0);
  console.log("runLog: all passed");
})();
