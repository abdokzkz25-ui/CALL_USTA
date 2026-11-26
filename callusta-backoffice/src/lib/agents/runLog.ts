// agent_runs (spec §4.5). ponytail: in-memory, becomes a Supabase migration
// once the backend exists; lost on server restart.

export type AgentRun = {
  id: string;
  agent: "intake" | "quote" | "status" | "handsfree";
  userId: string | null;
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

export const _runs: AgentRun[] = [];
const RETENTION_MS = 90 * 86400_000;

export function logRun(r: Omit<AgentRun, "id" | "createdAt" | "humanDecision">): AgentRun {
  const cutoff = Date.now() - RETENTION_MS;
  for (let i = _runs.length - 1; i >= 0; i--) if (_runs[i].createdAt.getTime() < cutoff) _runs.splice(i, 1);
  const run: AgentRun = { ...r, id: crypto.randomUUID(), humanDecision: null, createdAt: new Date() };
  _runs.push(run);
  // Dev trace: one line per run so a failing phone test is visible in the server log.
  if (process.env.NODE_ENV !== "production") console.log(`[agents] ${r.agent} ${r.inputKind} ${r.status} ${r.latencyMs}ms "${(r.transcript ?? "").slice(0, 80)}"`);
  return run;
}

export function setDecision(id: string, d: "confirmed" | "edited" | "discarded"): boolean {
  const run = _runs.find((r) => r.id === id);
  if (!run) return false;
  run.humanDecision = d;
  return true;
}

export function spentTodayUsd(now: Date = new Date()): number {
  const day = now.toDateString();
  return _runs.filter((r) => r.createdAt.toDateString() === day).reduce((s, r) => s + r.costUsd, 0);
}

// USD per 1M tokens [input, output]. Groq rates from groq.com/pricing
// (checked 2026-11-23). OpenAI rates: verify on openai.com/api/pricing
// before relying on the budget cap with LLM_PROVIDER=openai.
const PRICES: Record<string, [number, number]> = {
  "openai/gpt-oss-120b": [0.15, 0.6],
  "openai/gpt-oss-20b": [0.075, 0.3],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1-nano": [0.1, 0.4],
};

/** Unknown or local models cost 0 (caller flags `price_unknown`). */
export function costUsd(model: string, inTok: number, outTok: number): number {
  const p = PRICES[model];
  return p ? (inTok * p[0] + outTok * p[1]) / 1_000_000 : 0;
}

export function priceKnown(model: string): boolean {
  return model in PRICES;
}
