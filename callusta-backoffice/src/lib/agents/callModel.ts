import { ProviderError } from "./providerError";

export type ModelCall = { agent: "intake" | "quote" | "status"; system: string; user: string; schemaName: string; schema: object };
export type ModelResult = { json: unknown; usage: { in: number; out: number }; model: string; refused: boolean };

/** One structured-output chat call, swappable by LLM_PROVIDER (spec §4.3).
 * openai | openai-compatible (Groq, Ollama, OpenRouter) share one code path. */
export async function callModel(p: ModelCall): Promise<ModelResult> {
  const provider = process.env.LLM_PROVIDER ?? "openai";
  const cfg =
    provider === "openai"
      ? { base: "https://api.openai.com/v1", key: process.env.OPENAI_API_KEY, model: process.env[`AGENT_MODEL_${p.agent.toUpperCase()}`] ?? "gpt-4.1-mini" }
      : provider === "openai-compatible"
        ? { base: process.env.LLM_BASE_URL ?? "", key: process.env.LLM_API_KEY, model: process.env.LLM_MODEL ?? "" }
        : null;
  if (!cfg) throw new ProviderError("provider", `unknown LLM_PROVIDER ${provider}`);

  const res = await fetch(`${cfg.base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key ?? ""}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: "system", content: p.system },
        { role: "user", content: p.user },
      ],
      response_format: { type: "json_schema", json_schema: { name: p.schemaName, strict: true, schema: p.schema } },
    }),
  });
  // Never echo the provider body: it can quote the key back.
  if (!res.ok) throw new ProviderError("http", `llm http ${res.status}`);
  const data = await res.json();
  const choice = data.choices?.[0];
  const usage = { in: data.usage?.prompt_tokens ?? 0, out: data.usage?.completion_tokens ?? 0 };
  if (choice?.message?.refusal) return { json: null, usage, model: cfg.model, refused: true };
  if (choice?.finish_reason !== "stop") throw new ProviderError("bad_json", `finish_reason ${choice?.finish_reason}`);
  try {
    return { json: JSON.parse(choice.message.content), usage, model: cfg.model, refused: false };
  } catch {
    throw new ProviderError("bad_json");
  }
}
