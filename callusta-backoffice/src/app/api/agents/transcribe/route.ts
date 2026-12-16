import { checkGuard } from "@/lib/agents/guard";
import { getStore } from "@/lib/agents/runLog";
import { maskPii } from "@/lib/agents/mask";
import { MAX_AUDIO_BYTES, tooBig, safeLang, audioSeconds, gate, gateResponse, STT_USD_PER_MIN } from "@/lib/agents/limits";
import { transcribe } from "@/lib/agents/transcribe";

// Speech-to-text only — the usta's short voice reply in hands-free mode
// ("bir", "iki", "geç"). The phone maps the words to an action itself;
// nothing here reads or writes a job.
export async function POST(request: Request) {
  const g = await checkGuard(request.headers);
  if (!g.ok) return Response.json({ error: g.reason }, { status: g.status });
  if (tooBig(request)) return Response.json({ error: "too_large" }, { status: 413 });
  // Rate limit -> 429; daily quota / global budget -> 200 fallback (the app falls back to the manual form either way).
  const gt = await gate(getStore, g.userId, "transcribe", 20);
  if (gt !== "ok") return gateResponse(gt);
  const fd = await request.formData().catch(() => null);
  const audio = fd?.get("audio");
  if (!(audio instanceof Blob)) return Response.json({ error: "bad_request" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: "too_large" }, { status: 413 });
  const durationSec = audioSeconds(fd?.get("durationSec"), audio.size);
  const started = Date.now();
  try {
    const t = await transcribe(audio, { hintLanguage: safeLang(fd?.get("language")), durationSec });
    await getStore().log({ agent: "handsfree", userId: g.userId, jobId: null, inputKind: "audio", transcript: maskPii(t.text), language: t.language, model: "", outputJson: null, flags: [], latencyMs: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: (durationSec / 60) * STT_USD_PER_MIN, status: "ok" }).catch(() => {});
    return Response.json({ status: "ok", text: t.text });
  } catch (e) {
    console.error("[agents/transcribe]", e instanceof Error ? e.message : e);
    return Response.json({ status: "fallback", reason: "error" });
  }
}
