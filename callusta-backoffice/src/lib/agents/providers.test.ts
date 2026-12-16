// Run: npx tsx src/lib/agents/providers.test.ts
import assert from "node:assert/strict";
import { transcribe } from "./transcribe";
import { callModel, _resetBreaker } from "./callModel";
import { ProviderError } from "./providerError";
import { costUsd, priceKnown } from "./runLog";

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
let reply: () => Response;
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url, init });
  return reply();
}) as typeof fetch;
const json = (o: unknown, status = 200) => () => new Response(JSON.stringify(o), { status });
const setEnv = (e: Record<string, string | undefined>) => {
  for (const k of ["STT_PROVIDER", "STT_MODEL", "OPENAI_API_KEY", "GROQ_API_KEY", "LLM_PROVIDER", "LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL", "AGENT_MODEL_INTAKE", "LLM_CHAIN"]) delete process.env[k];
  Object.assign(process.env, e);
  _resetBreaker();
  calls = [];
};
const audio = new Blob([new Uint8Array([1, 2, 3])], { type: "audio/m4a" });
const rejectsWith = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e) => e instanceof ProviderError && e.code === code);
};

async function main() {
  // stt_openai
  setEnv({ OPENAI_API_KEY: "sk-test" });
  reply = json({ text: "lastik patladı" });
  const t = await transcribe(audio, { hintLanguage: "tr", durationSec: 10 });
  assert.equal(calls[0].url, "https://api.openai.com/v1/audio/transcriptions");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer sk-test");
  const fd = calls[0].init.body as FormData;
  assert.equal(fd.get("model"), "gpt-4o-mini-transcribe");
  assert.equal(fd.get("language"), "tr");
  assert.deepEqual(t, { text: "lastik patladı", language: "tr", durationSec: 10 });

  // stt_groq
  setEnv({ STT_PROVIDER: "hosted-whisper", GROQ_API_KEY: "gsk-test" });
  reply = json({ text: "привет", language: "russian" });
  const g = await transcribe(audio, { durationSec: 5 });
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/audio/transcriptions");
  assert.equal((calls[0].init.body as FormData).get("model"), "whisper-large-v3-turbo");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer gsk-test");
  assert.equal(g.language, "russian");

  // stt_too_long
  calls = [];
  await rejectsWith(transcribe(audio, { durationSec: 121 }), "too_long");
  assert.equal(calls.length, 0);
  setEnv({ STT_PROVIDER: "nope" });
  await rejectsWith(transcribe(audio, { durationSec: 1 }), "provider");

  const p = { agent: "intake" as const, system: "s", user: "u", schemaName: "t", schema: { type: "object" } };
  const ok = json({ choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }], usage: { prompt_tokens: 11, completion_tokens: 3 } });

  // llm_openai_body
  setEnv({ OPENAI_API_KEY: "sk-test" });
  reply = ok;
  const r = await callModel(p);
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  const body = JSON.parse(calls[0].init.body as string);
  assert.equal(body.model, "gpt-4.1-mini");
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(body.response_format.json_schema.strict, true);
  assert.deepEqual(r, { json: { ok: true }, usage: { in: 11, out: 3 }, model: "gpt-4.1-mini", refused: false });

  // llm_compatible
  setEnv({ LLM_PROVIDER: "openai-compatible", LLM_BASE_URL: "http://localhost:11434/v1", LLM_MODEL: "qwen3:8b" });
  reply = ok;
  const c = await callModel(p);
  assert.equal(calls[0].url, "http://localhost:11434/v1/chat/completions");
  assert.equal(c.model, "qwen3:8b");

  // llm_refusal / length / http / bad provider
  setEnv({ OPENAI_API_KEY: "sk-secret-123" });
  reply = json({ choices: [{ message: { content: null, refusal: "no" }, finish_reason: "stop" }], usage: {} });
  assert.deepEqual((await callModel(p)).refused, true);
  reply = json({ choices: [{ message: { content: '{"ok":' }, finish_reason: "length" }], usage: {} });
  await rejectsWith(callModel(p), "bad_json");
  reply = json({ error: { message: "bad key sk-secret-123" } }, 401);
  await assert.rejects(callModel(p), (e) => e instanceof ProviderError && e.code === "http" && !e.message.includes("sk-secret-123"));
  setEnv({ LLM_PROVIDER: "nope" });
  await rejectsWith(callModel(p), "provider");

  // chain: 429 falls through, answering model reported, breaker skips for 60s
  const chain = { LLM_CHAIN: "groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b", GROQ_API_KEY: "gsk-test" };
  const modelOf = (c: Call) => JSON.parse(c.init.body as string).model;
  const real = Date.now;
  setEnv(chain);
  let n = 0;
  reply = () => (n++ === 0 ? new Response("{}", { status: 429 }) : ok());
  const f = await callModel(p);
  assert.deepEqual(calls.map(modelOf), ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  assert.equal(calls[0].url, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(f.model, "openai/gpt-oss-20b");
  calls = [];
  reply = ok;
  await callModel(p); // breaker: 120b skipped
  assert.deepEqual(calls.map(modelOf), ["openai/gpt-oss-20b"]);
  const t0 = real();
  Date.now = () => t0 + 61_000;
  calls = [];
  await callModel(p); // breaker expired
  Date.now = real;
  assert.deepEqual(calls.map(modelOf), ["openai/gpt-oss-120b"]);

  // chain: timeout falls through (and is a ProviderError when the chain is exhausted)
  setEnv(chain);
  const timeoutErr = () => Promise.reject(new DOMException("t", "TimeoutError"));
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return calls.length === 1 ? timeoutErr() : reply();
  }) as typeof fetch;
  reply = ok;
  assert.equal((await callModel(p)).model, "openai/gpt-oss-20b");
  globalThis.fetch = (async () => timeoutErr()) as typeof fetch;
  setEnv(chain);
  await rejectsWith(callModel(p), "timeout");
  // all open: first entry is tried anyway
  globalThis.fetch = realFetch;
  calls = [];
  reply = ok;
  assert.equal((await callModel(p)).model, "openai/gpt-oss-120b");

  // chain: 400 does not fall through
  setEnv(chain);
  reply = json({ error: "bad" }, 400);
  await rejectsWith(callModel(p), "http");
  assert.equal(calls.length, 1);

  // stt chain: turbo 503, then large-v3
  setEnv({ STT_PROVIDER: "hosted-whisper", GROQ_API_KEY: "gsk-test" });
  n = 0;
  reply = () => (n++ === 0 ? new Response("{}", { status: 503 }) : json({ text: "ok" })());
  await transcribe(audio, { durationSec: 5 });
  assert.deepEqual(calls.map((c) => (c.init.body as FormData).get("model")), ["whisper-large-v3-turbo", "whisper-large-v3"]);

  // prices: unknown model is not free
  assert.equal(priceKnown("nope"), false);
  assert.equal(costUsd("nope", 1_000_000, 0), 5);
  assert.equal(costUsd("openai/gpt-oss-120b", 1_000_000, 1_000_000), 0.33 + 0.71);

  console.log("providers: all passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
