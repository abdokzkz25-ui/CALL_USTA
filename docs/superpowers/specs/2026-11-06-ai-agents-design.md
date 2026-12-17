# Call Usta AI agents: design

**Date:** 2026-11-06
**Status:** draft for founder review
**Scope:** the first three AI agents: driver voice intake, mechanic voice-to-quote and driver job-status assistant. Also covers the shared agent backbone they all run on.
**Parent documents:** `docs/product/CALL_USTA-FINAL-PLAN.md` §7 (agent rollout, rules), `docs/product/CALL_USTA-TURKEY-AI-PLAN.md` Part B, `../../turkey-plan/r-agents.md`, `../../turkey-plan/r-app-reviews.md`, `docs/turkey/DECISIONS.md`.

---

## 1. Why

The user research (7,285 Turkish app-store reviews and competitor deep-dives) found these pains:

- **Drivers** wait too long for help, can't reach support (13–23% of bad reviews in tow, freight and usta apps), fear surprise extra charges, and many don't speak Turkish (the app already ships TR/EN/AR/RU/FA).
- **Ustas** hate fake or unclear leads ("para tuzağı", money trap). The plan also makes itemised quotes mandatory, and typing those on a phone at the roadside is slow.
- **Founders** run ops alone, staffed 08:00–20:00 Mon–Sat only. Every question a driver can't answer for himself becomes a phone call.

The agents exist to make these three moments faster: describing the breakdown, writing the quote, and asking "where is my usta?" The agents never make decisions.

## 2. Goals, non-goals, anti-goals

**Goals**
1. A driver can describe a breakdown by voice in Turkish, English, Arabic, Russian or Farsi and get a pre-filled request he only has to confirm.
2. A mechanic can speak a quote and get the itemised quote form pre-filled; he checks it and sends it.
3. A driver can ask, in his language, about his own active job (status, ETA, price, next step) and get a correct answer at any hour, with a clear path to a human.
4. Every agent run is logged with input, output, latency, cost and the human's final decision, so we can measure quality and cost.
5. The speech-to-text engine can be swapped (open-source local, hosted open-source, or paid API) without touching the agents.

**Non-goals (this design)**
- WhatsApp channel. It comes once there is a shared backend (see §8).
- Fleet copilot, quote explainer, invoice reader, onboarding reader, diagnosis helper (Phase 2/3 in the plan).
- Spoken (text-to-speech) answers. The status assistant replies in text.
- Kurdish speech recognition (see §6.3).

**Anti-goals: if any of these happens, the design has failed even if it "works"**
- An agent sets, changes, suggests or invents a price, approves a gate, picks or assigns a provider, or marks money as paid. (Plan rule: *"No agent sets prices, approves gates, assigns jobs or moves money."*)
- A job or quote is created without the human tapping confirm.
- The status assistant answers about a job the asker doesn't own, or invents an ETA or price that isn't in the job data.
- A failed agent blocks the user. The manual form must always be one tap away.
- An AI key ships inside the mobile app.

## 3. Constraints (from the code as it is today)

- **Both apps run in demo mode.** `callusta-app` keeps jobs in an in-memory `demoDb` on the phone. `callusta-backoffice` (Next.js 16) has its own separate in-memory demo DB. **They do not share state.** The phone app makes no network calls today.
- The Supabase migrations (0001–0024) exist but no backend is provisioned. `DECISIONS.md` conflict #1 says AI ships *behind a flag* after the core flow. This design follows that: everything is behind `EXPO_PUBLIC_AGENTS_ENABLED` / `AGENTS_ENABLED`, defaults off, with manual flows unchanged.
- Agents run **on the backoffice server** as `/api/agents/*` route handlers (TURKEY-AI-PLAN Part B). The phone calls them over HTTP. In development that means the laptop's LAN IP or an ngrok tunnel (`@expo/ngrok` is already a dev dependency).
- `callusta-backoffice/AGENTS.md`: this Next.js version has breaking changes, so read `node_modules/next/dist/docs/` before writing route handlers. `callusta-app/AGENTS.md`: read the versioned Expo docs before adding the recording module.
- Quote lines today are `LineItem = { key: string; amount: number }` with fixed i18n keys (`diagnostic`, `labor`, `minorParts` …). Voice-to-quote needs free-text part names, so `LineItem` gains an optional `label` (see §5.2).
- Money is whole lira in demo and integer kuruş at the DB layer (D3). Agents output numbers only as the mechanic said them; conversion happens in ordinary code.

## 4. Shared backbone (all agents)

```
phone app ──HTTP──▶ backoffice /api/agents/<agent>
                       │
                       ├─ auth check (who is asking, which job)
                       ├─ [audio] ─▶ Transcriber (swappable) ─▶ text + language
                       ├─ model call via callModel (OpenAI default, swappable; structured output, no tools)
                       ├─ validate output against schema; rule checks in code
                       ├─ write agent_runs row
                       └─▶ draft / answer back to phone ──▶ human confirms
```

**4.1 One function per agent, no framework.** Each agent is a single server function: build the prompt, make one model call with structured output (JSON schema) through `callModel` (§4.3), validate the result, then return it. Intake may make a second call after the driver answers follow-up questions. No agent loop, no general tool use, no agent framework (r-agents.md §6).

**4.2 Transcriber interface.** `transcribe(audio, hintLanguage?) → { text, language, confidence?, durationSec }`. There are three implementations, chosen by env var `STT_PROVIDER`:

| Provider | What it is | When |
|---|---|---|
| `openai` (**default**) | OpenAI transcription API (`STT_MODEL`, default `gpt-4o-mini-transcribe`), using the same `OPENAI_API_KEY` | Development and pilot. No setup, the founder has OpenAI credits |
| `local-whisper` | Open-source **faster-whisper** `large-v3-turbo` on the founder's RTX 4050, exposed as a tiny local HTTP service | Free option, and for comparison in the 50-note test |
| `hosted-whisper` | The same open-source Whisper on a hosted API (Groq or similar) | Cheap pilot option if OpenAI cost matters |

**4.3 Model provider (swappable).** *(Changed 2026-11-22: founder has OpenAI credits; OpenAI is now the default.)* The agents call one function, `callModel({ system, user, schema, agent }) → { json, usage, model, refused }`. It is chosen by `LLM_PROVIDER`:

| `LLM_PROVIDER` | Settings | Notes |
|---|---|---|
| `openai` (**default**) | `OPENAI_API_KEY`, model per agent `AGENT_MODEL_<AGENT>` (default `gpt-4.1-mini`) | Structured output via `response_format: { type: "json_schema", strict: true }`. Check `refusal` and `finish_reason` before reading content |
| `openai-compatible` | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Ollama on the laptop (`http://localhost:11434/v1`, e.g. `qwen3:8b`), Groq, OpenRouter. Free options |
| `anthropic` | `ANTHROPIC_API_KEY`, e.g. `claude-haiku-5-5` | Kept as an option for the comparison |

All guardrails, validation and the 112 rule live in ordinary code *after* `callModel`, so changing provider never weakens safety. The 50-note test compares providers and models on accuracy, safety recall, latency and cost, and the founder picks. Model names are configuration, not code: check the provider's current model list before setting them.

**4.4 Guardrails, enforced in code (not only in the prompt)**
- No route can write a job, quote, approval or payment. Agents return **drafts**, and the existing app actions (`requestHelp`, `submitQuote`) do the writing after the human confirms.
- The output schema has no field that could carry an AI-originated price. Voice-to-quote amounts are checked against the transcript (§5.2).
- Per-request limits: max 2 minutes of audio, max input text length, and a per-user and per-day spend cap (`AGENT_DAILY_BUDGET_USD`). Over the cap, return "use the manual form".
- Off-topic or abusive input gets a fixed polite refusal plus a human-contact option. This is also what WhatsApp's task-specific-bot policy requires later.
- Timeouts: if transcription plus the model take longer than 20 s, return a fallback and show the manual form.

**4.5 Run log.** One `agent_runs` record per call: `id, agent, user_id, job_id, input_kind (audio/text), transcript, language, model, output_json, flags, latency_ms, input_tokens, output_tokens, cost_usd, status (ok/fallback/error/refused), human_decision (confirmed/edited/discarded), created_at`. In demo mode it lives in the backoffice in-memory DB. Later it becomes a migration. `human_decision` is reported back by the app after the user confirms or discards. That field is how we measure quality.

**4.6 Privacy (KVKK).** Voice notes and location are personal data. The design assumes the following, and they need advisor sign-off before real users:
- Show a one-line consent notice before the first recording.
- Don't keep audio after transcription by default (`KEEP_AUDIO=false`). The evaluation set uses only consented recordings.
- Keep transcripts in `agent_runs` for 90 days.

## 5. The three agents

### 5.1 Yol Asistanı: driver voice intake (build first)

**Where:** a microphone button on `HomeScreen` next to the description field. Typing stays exactly as today.

**Flow**
1. The driver holds the button and speaks (or types into the assistant), up to 2 minutes.
2. `POST /api/agents/intake` gets the audio or text, plus app language and GPS pin with accuracy.
3. Transcribe, then call the model, which returns:
   - `category`, `subcategory` from the existing `issues.ts` ids (enum-constrained)
   - `description_tr` (a clean Turkish summary for the usta) and `description_original`
   - `can_move` (yes/no/unknown), `service_type` (repair/tow/tow_and_repair)
   - `safety_flags[]` from `blocking_traffic | fire_smoke | highway_shoulder | injury | hazardous_load`
   - `landmark` (free text, e.g. "Gebze gişeleri sonrası")
   - `truck_details` (make/model/plate if mentioned)
   - `uncertain_fields[]`, `follow_up_questions[]` (max 2, in the driver's language)
4. If there are follow-up questions, the app shows them. The driver answers by voice or tap, and a second call merges the answers. That's two questions max, after which whatever is unknown stays unknown.
5. The app pre-fills the existing form: category, subcategory, description and the blocking-traffic switch. The driver sees a summary card with the map pin and taps **confirm**. Only then does `requestHelp()` run.
6. If `injury` or `fire_smoke` is flagged, the app shows **112** prominently *before* anything else. Any safety flag or low-confidence result is also marked for operators (in demo: a flag on the run log; later: the ops board).

**The mechanic side gets this for free:** `description_tr` and the flags are shown on the mechanic's job card, so a Russian-speaking driver's request reads in Turkish for the usta.

**Fallback:** any error or timeout shows a toast and leaves the manual form as it was. Nothing the driver typed is lost.

### 5.2 Voice-to-quote: mechanic

**Where:** a microphone button on the quote step of `MechanicJobScreen` (the `sendQuote` form), and on the range/tow-price steps.

**Flow**
1. The usta speaks, for example "iki enjektör, parça dört bin, işçilik bin beş yüz, yol beş yüz" ("two injectors, parts 4,000, labour 1,500, travel 500").
2. `POST /api/agents/quote-draft` gets the audio or text and the job id. Transcribe, then call the model, which returns `line_items[]: { kind: parts|labor|travel|diagnostic|other, label, amount, amount_quote_from_transcript }` plus `unparsed_text`.
3. **Code check (not AI):** every `amount` must appear as a number spoken in the transcript. The model copies the exact span into `amount_quote_from_transcript`, and code checks that the span exists and parses to that amount. Any line that fails is dropped and shown as "couldn't read this price, please type it". The total is computed in code, never taken from the model.
4. The form fills in. The usta edits anything and taps **send quote**. The existing `submitQuote(lineItems, total)` runs unchanged.
5. `LineItem` becomes `{ key: string; amount: number; label?: string }`. `key` is the `kind`, and `label` is the free-text part name. Existing screens fall back to the i18n key when `label` is missing.

**Rule check:** the AI only turns the usta's spoken numbers into form fields. It never suggests or adjusts a price, which fits the plan's rule that "Providers set all prices".

### 5.3 Job-status assistant: driver (in-app first)

**Where:** a "Soru sor / Ask" button on `TrackingScreen` and `QuoteScreen` for the driver's active job. It opens a small chat sheet, with typing or a voice note.

**Flow**
1. `POST /api/agents/job-status` gets the question, plus a **job snapshot** that the server builds or receives: status, the status timeline with timestamps, provider name, ETA (computed by the existing haversine code), the current quote's line items and total, the approval state, and the cancellation obligation from the last approved gate.
2. The model answers **only from the snapshot**, in the driver's language. Each answer is 1–3 sentences and must say "I don't know, here's how to reach a person" when the snapshot doesn't contain the answer.
3. Every reply has a **"Talk to a person"** button:
   - During desk hours (08:00–20:00 Mon–Sat): it opens chat or a call to ops.
   - Outside desk hours: it shows the hours and the 112 or tow fallback options, which the plan already requires.
4. It does not answer outside the job's scope. Off-topic questions get the fixed refusal.

**Demo-mode note:** there is no shared backend, so in demo the phone sends the snapshot with the question. The server treats it as untrusted display data, and the only harm possible is a wrong answer to the same user who sent it. Once Supabase is live, the server builds the snapshot itself from the job id plus the user's auth, and the client snapshot is removed. This is a required change before real users, and the code must carry a `TODO(backend)` at that point.

## 5.4 Builder-review resolutions (2026-11-06)

- **Scope approval:** FINAL-PLAN §7 lists only intake for Phase 1. Voice-to-quote and the job-status assistant were added by the founder in conversation on 2026-11-06. Record this in `docs/turkey/DECISIONS.md` when the build starts.
- **Demo-mode auth (designer's call):**
  - `/api/agents/*` are excluded from the `proxy.ts` login redirect.
  - Every request must carry a shared `AGENTS_DEMO_TOKEN`.
  - `AGENT_DAILY_BUDGET_USD` is **one global cap** while there is no real identity.
  - The routes **refuse to run when `NODE_ENV=production`** unless real Supabase auth is wired. So a publicly deployed backoffice can never expose the model API key, and agents are LAN/ngrok-only until then.
- **Quantity × unit price (designer's call):**
  - `LineItem` becomes `{ key; amount; label?; qty?; unitPrice? }`.
  - The model returns `qty` and `unit_price`, each with its transcript span.
  - Code checks both spans and computes `amount = qty × unit_price` and the total.
  - Receipt/invoice rendering shows "2 × ₺2.000" when `qty > 1`.
- **Amount parsing (designer's call):** voice-to-quote is **Turkish-only** for this build. The checker parses digits plus Turkish number words (sıfır…dokuz, on…doksan, yüz, bin, milyon, "buçuk"). Ustas are the Turkish-speaking side, and other languages fall back to typing.
- **Range and tow-price steps (designer's call):** no voice input in this build. Voice-to-quote covers only the itemised firm-quote step.
- **Cancellation questions (designer's call):** the status assistant **does not state cancellation costs**. The snapshot carries no cancellation field. Asked about cancelling, it says it can't confirm the cost and offers the human contact. Revisit once A5/A6 store the obligation on the job.
- **"Talk to a person" (designer's call):**
  - A `tel:` link to a configurable `EXPO_PUBLIC_OPS_PHONE`, plus the desk hours. No in-app ops chat until the shared backend exists.
  - Out-of-hours screen: 112 for injury or fire, and the existing "no mechanic" tow-fallback path.
  - The founder supplies the ops number.

## 6. Decisions made in this design (founder can override)

1. **In-app before WhatsApp.** WhatsApp needs a shared backend (the bot must read the job from the server), a Meta Business account, a verified number and approved templates. All of that comes after Supabase is live. The agent functions are written channel-agnostic, so WhatsApp later is a new adapter, not a rewrite.
2. **OpenAI first for both model and speech-to-text** (founder has credits, zero setup). Free/local options (Ollama, faster-whisper) stay one env var away; the 50-note test decides for the pilot.
3. **Kurdish is not supported by Whisper.** Kurdish-speaking drivers use typing, which the model can read, or pick Turkish. Revisit with a dedicated Kurdish model if pilot drivers need it.
4. **Flag-gated, demo-mode build now.** This follows DECISIONS conflict #1: manual flows stay the default, and the agents switch on per environment.
5. **Text replies only** for the status assistant (no text-to-speech).

## 7. Evaluation before switching on for real users

- **50-note voice set:** real drivers and ustas recorded with consent, with roadside noise, accents and mixed TR/EN/AR/RU. Each note is labelled with the expected category, can-move, service type, safety flags, and (for quotes) line items.
- **Pass bar (proposal):**
  - Category correct ≥ 85%.
  - Safety flags: **no missed `injury`/`fire_smoke`** (recall 100% on the set).
  - Quote amounts: 0 invented amounts (enforced by code, so it should be guaranteed), ≥ 90% of spoken lines captured.
  - Median end-to-end latency ≤ 8 s.
- **Status assistant:** 30 scripted questions across job states, plus 10 off-topic or "trick" questions. Pass bar: 0 invented facts and 100% correct refusals.
- The same script compares STT providers and LLM providers/models on accuracy and cost per run, and the founder picks.
- **In use:** watch `human_decision`. A high "edited/discarded" rate means the agent isn't helping.

## 8. Later (not in this build)

- WhatsApp adapter for intake and status: Cloud API or a BSP, utility templates and webhook, once Supabase is live.
- Server-built job snapshot, `agent_runs` migration and an ops-board view of runs, flags and costs.
- Phase 2 agents from the plan.

## 9. What the founder needs to provide

| Item | Needed for | When |
|---|---|---|
| **OpenAI API key** (platform.openai.com), put in `callusta-backoffice/.env.local` as `OPENAI_API_KEY` | All three agents + speech-to-text | Before building |
| A monthly spend limit set in the OpenAI dashboard | Cost safety | Before building |
| Python 3.10+ with CUDA (local faster-whisper), or Ollama (local LLM) | Free/local options only | Optional |
| Groq (or similar) API key | Hosted open-source Whisper for the pilot | Before the pilot, not now |
| 50 consented voice recordings from drivers and ustas | Evaluation | Before real users |
| KVKK advisor sign-off on voice/transcript consent and retention | Real users | Before real users |
| Meta Business account + WhatsApp number | WhatsApp channel | Later |

## 10. Left to the builder

- Exact prompt wording, JSON schemas and file layout under `src/app/api/agents/` and `src/lib/agents/`.
- How the local faster-whisper service is started (a small Python script with a `/transcribe` endpoint is enough).
- UI details of the mic button, recording state, summary card and chat sheet, following the existing design system (`docs/superpowers/specs/2026-10-30-sol-redesign-design.md`).
- Phone-to-laptop connectivity in development (LAN IP vs ngrok), configured through `EXPO_PUBLIC_AGENTS_URL`.
