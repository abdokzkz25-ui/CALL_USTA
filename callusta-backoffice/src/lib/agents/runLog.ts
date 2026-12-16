// agent_runs (spec §4.5) + per-user quota/rate limit behind one port.
// Memory adapter: no Supabase config (dev/demo) and tests. Postgres adapter:
// PostgREST with the service-role key — SERVER-ONLY, never import from client code.

export type AgentRun = {
  id: string;
  agent: "intake" | "quote" | "status" | "handsfree";
  userId: string;
  jobId: string | null;
  inputKind: "audio" | "text";
  transcript: string;
  language: string;
  model: string;
  outputJson: unknown;
  flags: string[];
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  status: "ok" | "fallback" | "error" | "refused";
  humanDecision: "confirmed" | "edited" | "discarded" | null;
  createdAt: Date;
};
export type NewRun = Omit<AgentRun, "id" | "createdAt" | "humanDecision">;
export type Decision = "confirmed" | "edited" | "discarded";
export type QuotaKind = "intake" | "transcribe";

export type RunStore = {
  log(run: NewRun): Promise<AgentRun>;
  /** false when the run does not exist or belongs to another user. */
  setDecision(id: string, userId: string, d: Decision): Promise<boolean>;
  /** false once today's per-user limit for `kind` is used up. */
  consumeQuota(userId: string, kind: QuotaKind, cost: number): Promise<boolean>;
  /** false once the user exceeded `max` hits in the window. */
  rateLimit(userId: string, key: string, windowS: number, max: number): Promise<boolean>;
  /** Sum of cost_usd of all runs since the start of the UTC day (global kill switch). */
  spentTodayUsd(): Promise<number>;
};

const RETENTION_MS = 30 * 86400_000; // matches the pg_cron retention in 0025
const QUOTA_LIMITS: Record<QuotaKind, number> = { intake: 20, transcribe: 200 }; // same as rpc_consume_ai_quota

function trace(r: NewRun) {
  // Dev trace: one line per run so a failing phone test is visible in the server log.
  if (process.env.NODE_ENV !== "production") console.log(`[agents] ${r.agent} ${r.inputKind} ${r.status} ${r.latencyMs}ms`);
}

export function createMemoryStore(): RunStore & { runs: AgentRun[] } {
  const runs: AgentRun[] = [];
  const quota = new Map<string, number>();
  const windows = new Map<string, { start: number; count: number }>();
  return {
    runs,
    async log(r) {
      const cutoff = Date.now() - RETENTION_MS;
      for (let i = runs.length - 1; i >= 0; i--) if (runs[i].createdAt.getTime() < cutoff) runs.splice(i, 1);
      const run: AgentRun = { ...r, id: crypto.randomUUID(), humanDecision: null, createdAt: new Date() };
      runs.push(run);
      trace(r);
      return run;
    },
    async setDecision(id, userId, d) {
      const run = runs.find((x) => x.id === id && x.userId === userId);
      if (!run) return false;
      run.humanDecision = d;
      return true;
    },
    async consumeQuota(userId, kind) {
      const k = `${userId}:${kind}:${new Date().toISOString().slice(0, 10)}`;
      const n = quota.get(k) ?? 0;
      if (n >= QUOTA_LIMITS[kind]) return false;
      quota.set(k, n + 1);
      return true;
    },
    async spentTodayUsd() {
      const day = new Date().toISOString().slice(0, 10);
      return runs.filter((r) => r.createdAt.toISOString().slice(0, 10) === day).reduce((a, r) => a + r.costUsd, 0);
    },
    async rateLimit(userId, key, windowS, max) {
      const k = `${userId}:${key}`;
      const start = Math.floor(Date.now() / 1000 / windowS) * windowS;
      const w = windows.get(k);
      const cur = w && w.start === start ? w : { start, count: 0 };
      cur.count++;
      windows.set(k, cur);
      return cur.count <= max;
    },
  };
}

export function createPgStore(url: string, serviceKey: string): RunStore {
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
  const rpcRaw = async (fn: string, args: object): Promise<unknown> => {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args), signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`${fn} ${res.status}`);
    return res.json();
  };
  const rpc = async (fn: string, args: object): Promise<boolean> => (await rpcRaw(fn, args)) === true;
  return {
    async log(r) {
      const run: AgentRun = { ...r, id: crypto.randomUUID(), humanDecision: null, createdAt: new Date() };
      const res = await fetch(`${url}/rest/v1/agent_runs`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=minimal" },
        body: JSON.stringify({
          id: run.id, user_id: r.userId, job_id: r.jobId, agent: r.agent, input_kind: r.inputKind, transcript: r.transcript,
          language: r.language, model: r.model, output_json: r.outputJson, flags: r.flags, latency_ms: r.latencyMs,
          input_tokens: r.inputTokens, output_tokens: r.outputTokens, cost_usd: r.costUsd, status: r.status,
        }),
        signal: AbortSignal.timeout(5000),
      });
      // An audit-log failure must not fail the driver's request.
      if (!res.ok) console.error("[agents] agent_runs insert failed", res.status);
      trace(r);
      return run;
    },
    async setDecision(id, userId, d) {
      // Filter on user_id too: one user cannot decide another user's run.
      const res = await fetch(`${url}/rest/v1/agent_runs?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}&select=id`, {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({ human_decision: d }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return false; // e.g. malformed uuid -> 400
      return ((await res.json()) as unknown[]).length > 0;
    },
    async spentTodayUsd() {
      const n = Number(await rpcRaw("rpc_spent_today_usd", {}));
      if (!Number.isFinite(n)) throw new Error("rpc_spent_today_usd bad value"); // fail closed
      return n;
    },
    consumeQuota: (userId, kind, cost) => rpc("rpc_consume_ai_quota", { p_uid: userId, p_kind: kind, p_cost: cost }),
    rateLimit: (userId, key, windowS, max) => rpc("rpc_rate_limit_hit", { p_uid: userId, p_key: key, p_window_seconds: windowS, p_max: max }),
  };
}

let cached: RunStore | undefined;
/** Supabase URL set -> Postgres (service key then required); otherwise memory. */
export function getStore(env: NodeJS.ProcessEnv = process.env): RunStore {
  if (cached) return cached;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return (cached = createMemoryStore());
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY missing");
  return (cached = createPgStore(url, key));
}

// USD per 1M tokens [input, output]. gpt-oss-120b: production-plan.md
// (section 3, "$0.33 / $0.71 per 1M"); other Groq rates from groq.com/pricing (2026-11-23).
// OpenAI rates: verify on openai.com/api/pricing before relying on the cost figures.
const PRICES: Record<string, [number, number]> = {
  "openai/gpt-oss-120b": [0.33, 0.71],
  "openai/gpt-oss-20b": [0.075, 0.3],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1-nano": [0.1, 0.4],
};
// Unknown models are priced high so cost figures fail safe (caller still flags `price_unknown`).
const UNKNOWN_PRICE: [number, number] = [5, 15];

export function costUsd(model: string, inTok: number, outTok: number): number {
  const p = PRICES[model] ?? UNKNOWN_PRICE;
  return (inTok * p[0] + outTok * p[1]) / 1_000_000;
}

export function priceKnown(model: string): boolean {
  return model in PRICES;
}
