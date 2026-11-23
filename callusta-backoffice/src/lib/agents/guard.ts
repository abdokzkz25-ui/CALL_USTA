import { timingSafeEqual } from "node:crypto";

export type GuardResult = { ok: true } | { ok: false; status: 401 | 403 | 503; reason: string };

/** Demo-mode gate for /api/agents/*: flag on, never in production
 * (no real auth yet — spec §5.4), shared demo token required. */
export function checkGuard(headers: Headers, env: NodeJS.ProcessEnv = process.env): GuardResult {
  if (env.AGENTS_ENABLED !== "true") return { ok: false, status: 503, reason: "disabled" };
  if (env.NODE_ENV === "production") return { ok: false, status: 503, reason: "production" };
  const expected = env.AGENTS_DEMO_TOKEN ?? "";
  const got = headers.get("x-agents-token") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, status: 401, reason: "unauthorized" };
  }
  return { ok: true };
}

/** One global daily cap while there is no real identity (spec §5.4). */
export function budgetLeft(spentTodayUsd: number, env: NodeJS.ProcessEnv = process.env): boolean {
  const cap = Number(env.AGENT_DAILY_BUDGET_USD ?? "2");
  return spentTodayUsd < cap;
}
