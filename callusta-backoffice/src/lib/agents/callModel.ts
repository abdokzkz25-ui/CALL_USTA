import { ProviderError } from "./providerError";

export type ModelCall = { agent: "intake" | "quote" | "status"; system: string; user: string; schemaName: string; schema: object };
export type ModelResult = { json: unknown; usage: { in: number; out: number }; model: string; refused: boolean };

const BREAK_MS = 60_000;
// ponytail: per-instance breaker; move to shared store if many instances
const openUntil = new Map<string, number>();

/** Fall through to the next entry on 429, 5xx, timeout, network error.
 * Not on other 4xx (our request or key is wrong; a sibling model would fail
 * the same way) nor on bad_json (a content problem, retrying burns budget). */
const fallsThrough = (e: unknown) =>
  e instanceof ProviderError && (e.code === "timeout" || e.code === "network" || (e.code === "http" && (e.status === 429 || (e.status ?? 0) >= 500)));

/** Try entries in order, skipping any tripped in the last 60s. If all are
 * open, try the first anyway (a stale breaker beats a guaranteed outage). */
export async function runChain<E extends { id: string }, T>(chain: E[], attempt: (e: E) => Promise<T>): Promise<T> {
  const now = Date.now();
  const live = chain.filter((e) => (openUntil.get(e.id) ?? 0) <= now);
  let last: unknown;
  for (const e of live.length ? live : chain.slice(0, 1)) {
    try {
      return await attempt(e);
    } catch (err) {
      if (!fallsThrough(err)) throw err;
      openUntil.set(e.id, Date.now() + BREAK_MS);
      last = err;
    }
  }
  throw last;
}
export const _resetBreaker = () => openUntil.clear();

/** POST and parse JSON with a hard timeout covering headers and body. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- provider JSON is untyped; callers narrow it
export async function postJson(url: string, init: RequestInit, ms: number, label: string): Promise<any> {
  try {
    const res = await fetch(url, { method: "POST", ...init, signal: AbortSignal.timeout(ms) });
    // Never echo the provider body: it can quote the key back.
    if (!res.ok) throw new ProviderError("http", `${label} http ${res.status}`, res.status);
    return await res.json();
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    const n = (e as Error)?.name;
    if (n === "TimeoutError" || n === "AbortError") throw new ProviderError("timeout", `${label} timeout`);
    if (e instanceof SyntaxError) throw new ProviderError("bad_json");
    throw new ProviderError("network", `${label} network error`);
  }
}

/** Chain entries come from LLM_CHAIN="groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b"
 * (prefix: openai | groq | compat; compat uses LLM_BASE_URL/LLM_API_KEY), else
 * the single-provider env (LLM_PROVIDER, LLM_MODEL...) is a chain of one. */
function chainFor(agent: string) {
  const bases: Record<string, { base: string; key?: string }> = {
    openai: { base: "https://api.openai.com/v1", key: process.env.OPENAI_API_KEY },
    groq: { base: "https://api.groq.com/openai/v1", key: process.env.GROQ_API_KEY },
    compat: { base: process.env.LLM_BASE_URL ?? "", key: process.env.LLM_API_KEY },
  };
  let spec = process.env.LLM_CHAIN;
  if (!spec) {
    const provider = process.env.LLM_PROVIDER ?? "openai";
    if (provider === "openai") spec = `openai:${process.env[`AGENT_MODEL_${agent.toUpperCase()}`] ?? "gpt-4.1-mini"}`;
    else if (provider === "openai-compatible") spec = `compat:${process.env.LLM_MODEL ?? ""}`;
    else throw new ProviderError("provider", `unknown LLM_PROVIDER ${provider}`);
  }
  return spec.split(",").map((s) => {
    const i = s.indexOf(":");
    const cfg = bases[s.slice(0, i).trim()];
    if (!cfg) throw new ProviderError("provider", `unknown LLM_CHAIN entry ${s.trim()}`);
    const model = s.slice(i + 1).trim();
    return { ...cfg, model, id: `${cfg.base}|${model}` };
  });
}

/** One structured-output chat call (spec §4.3), 8s timeout per entry,
 * falling through LLM_CHAIN. `model` in the result is the one that answered. */
export async function callModel(p: ModelCall): Promise<ModelResult> {
  return runChain(chainFor(p.agent), async (cfg) => {
    const data = await postJson(
      `${cfg.base}/chat/completions`,
      {
        headers: { Authorization: `Bearer ${cfg.key ?? ""}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: cfg.model,
          messages: [
            { role: "system", content: p.system },
            { role: "user", content: p.user },
          ],
          response_format: { type: "json_schema", json_schema: { name: p.schemaName, strict: true, schema: p.schema } },
        }),
      },
      8000,
      "llm",
    );
    const choice = data.choices?.[0];
    const usage = { in: data.usage?.prompt_tokens ?? 0, out: data.usage?.completion_tokens ?? 0 };
    if (choice?.message?.refusal) return { json: null, usage, model: cfg.model, refused: true };
    if (choice?.finish_reason !== "stop") throw new ProviderError("bad_json", `finish_reason ${choice?.finish_reason}`);
    try {
      return { json: JSON.parse(choice.message.content), usage, model: cfg.model, refused: false };
    } catch {
      throw new ProviderError("bad_json");
    }
  });
}
