import { ProviderError } from "./providerError";
import { postJson, runChain } from "./callModel";

const MAX_AUDIO_SEC = 120;

export type Transcript = { text: string; language: string; confidence?: number; durationSec: number };

/** Speech-to-text, swappable by STT_PROVIDER (spec §4.2). Both providers
 * speak the OpenAI /audio/transcriptions API. local-whisper: later plan. */
export async function transcribe(audio: Blob, opts: { hintLanguage?: string; durationSec: number }): Promise<Transcript> {
  if (opts.durationSec > MAX_AUDIO_SEC) throw new ProviderError("too_long");
  const provider = process.env.STT_PROVIDER ?? "openai";
  // STT_MODEL may be a comma list = fallback chain; hosted default: turbo, then large-v3.
  const models = (process.env.STT_MODEL ?? (provider === "hosted-whisper" ? "whisper-large-v3-turbo,whisper-large-v3" : "gpt-4o-mini-transcribe")).split(",");
  const cfg =
    provider === "openai"
      ? { url: "https://api.openai.com/v1/audio/transcriptions", key: process.env.OPENAI_API_KEY }
      : provider === "hosted-whisper"
        ? { url: "https://api.groq.com/openai/v1/audio/transcriptions", key: process.env.GROQ_API_KEY }
        : null;
  if (!cfg) throw new ProviderError("provider", `unknown STT_PROVIDER ${provider}`);

  const data = (await runChain(
    models.map((m) => ({ id: `${cfg.url}|${m.trim()}`, model: m.trim() })),
    (e) => {
      const fd = new FormData();
      fd.append("file", audio, "audio.m4a");
      fd.append("model", e.model);
      if (opts.hintLanguage) fd.append("language", opts.hintLanguage);
      return postJson(cfg.url, { headers: { Authorization: `Bearer ${cfg.key ?? ""}` }, body: fd }, 15000, "stt");
    },
  )) as { text?: string; language?: string };
  return { text: data.text ?? "", language: data.language ?? opts.hintLanguage ?? "unknown", durationSec: opts.durationSec };
}
