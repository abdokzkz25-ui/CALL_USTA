import { ProviderError } from "./providerError";

const MAX_AUDIO_SEC = 120;

export type Transcript = { text: string; language: string; confidence?: number; durationSec: number };

/** Speech-to-text, swappable by STT_PROVIDER (spec §4.2). Both providers
 * speak the OpenAI /audio/transcriptions API. local-whisper: later plan. */
export async function transcribe(audio: Blob, opts: { hintLanguage?: string; durationSec: number }): Promise<Transcript> {
  if (opts.durationSec > MAX_AUDIO_SEC) throw new ProviderError("too_long");
  const provider = process.env.STT_PROVIDER ?? "openai";
  const cfg =
    provider === "openai"
      ? { url: "https://api.openai.com/v1/audio/transcriptions", key: process.env.OPENAI_API_KEY, model: process.env.STT_MODEL ?? "gpt-4o-mini-transcribe" }
      : provider === "hosted-whisper"
        ? { url: "https://api.groq.com/openai/v1/audio/transcriptions", key: process.env.GROQ_API_KEY, model: "whisper-large-v3-turbo" }
        : null;
  if (!cfg) throw new ProviderError("provider", `unknown STT_PROVIDER ${provider}`);

  const fd = new FormData();
  fd.append("file", audio, "audio.m4a");
  fd.append("model", cfg.model);
  if (opts.hintLanguage) fd.append("language", opts.hintLanguage);
  const res = await fetch(cfg.url, { method: "POST", headers: { Authorization: `Bearer ${cfg.key ?? ""}` }, body: fd });
  if (!res.ok) throw new ProviderError("http", `stt http ${res.status}`);
  const data = (await res.json()) as { text?: string; language?: string };
  return { text: data.text ?? "", language: data.language ?? opts.hintLanguage ?? "unknown", durationSec: opts.durationSec };
}
