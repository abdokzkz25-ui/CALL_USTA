// Shared input caps for /api/agents/* (threat-model: cost exhaustion).
import type { RunStore } from "./runLog";

export const MAX_BODY_BYTES = 3_000_000;
export const MAX_AUDIO_BYTES = 2_000_000;
export const MAX_TEXT = 2000;
// ~16 KB/s lower-bound estimate (m4a); used when the client sends no usable durationSec.
const AUDIO_BYTES_PER_SEC = 16_000;
export const STT_USD_PER_MIN = 0.006; // conservative whisper-class price

export const tooBig = (request: Request) => Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES;
export const safeLang = (v: unknown) => (typeof v === "string" && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(v) ? v : "tr");
/** Client durationSec is only a claim: 0/NaN/negative falls back to a size estimate. */
export const audioSeconds = (claimed: unknown, size: number) => {
  const n = Number(claimed);
  return Number.isFinite(n) && n > 0 ? n : size / AUDIO_BYTES_PER_SEC;
};

export const globalCapUsd = (env: NodeJS.ProcessEnv = process.env) => {
  const n = Number(env.AGENT_GLOBAL_DAILY_USD ?? 5);
  return Number.isFinite(n) && n >= 0 ? n : 5;
};

export type Gate = "ok" | "rate_limit" | "quota" | "unavailable";
/** Store-backed gates in one place; any store failure fails closed. */
export async function gate(store: () => RunStore, userId: string, kind: "intake" | "transcribe", max: number): Promise<Gate> {
  try {
    const s = store();
    if ((await s.spentTodayUsd()) >= globalCapUsd()) return "quota";
    if (!(await s.rateLimit(userId, kind, 60, max))) return "rate_limit";
    if (!(await s.consumeQuota(userId, kind, 0))) return "quota";
    return "ok";
  } catch (e) {
    console.error("[agents] store", e instanceof Error ? e.message : e);
    return "unavailable";
  }
}
export const gateResponse = (g: Exclude<Gate, "ok">) =>
  g === "unavailable" ? Response.json({ status: "fallback", reason: "unavailable" }, { status: 503 })
    : Response.json({ status: "fallback", reason: g }, { status: g === "rate_limit" ? 429 : 200 });
