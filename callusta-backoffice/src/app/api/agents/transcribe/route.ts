import { checkGuard, budgetLeft } from "@/lib/agents/guard";
import { logRun, spentTodayUsd } from "@/lib/agents/runLog";
import { transcribe } from "@/lib/agents/transcribe";

// Speech-to-text only — the usta's short voice reply in hands-free mode
// ("bir", "iki", "geç"). The phone maps the words to an action itself;
// nothing here reads or writes a job.
export async function POST(request: Request) {
  const g = checkGuard(request.headers);
  if (!g.ok) return Response.json({ error: g.reason }, { status: g.status });
  if (!budgetLeft(spentTodayUsd())) return Response.json({ status: "fallback", reason: "budget" });
  const fd = await request.formData().catch(() => null);
  const audio = fd?.get("audio");
  if (!(audio instanceof Blob)) return Response.json({ error: "bad_request" }, { status: 400 });
  const started = Date.now();
  try {
    const t = await transcribe(audio, { hintLanguage: String(fd?.get("language") ?? "tr"), durationSec: Number(fd?.get("durationSec") ?? 0) });
    logRun({ agent: "handsfree", userId: null, jobId: null, inputKind: "audio", transcript: t.text, language: t.language, model: "", outputJson: null, flags: [], latencyMs: Date.now() - started, inputTokens: 0, outputTokens: 0, costUsd: 0, status: "ok" });
    return Response.json({ status: "ok", text: t.text });
  } catch (e) {
    console.error("[agents/transcribe]", e instanceof Error ? e.message : e);
    return Response.json({ status: "fallback", reason: "error" });
  }
}
