# Agent Backbone + Yol Asistanı (Driver Intake) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the shared agent backbone on the backoffice server and the first agent, Yol Asistanı. The driver speaks or types the breakdown and gets a pre-filled request, which they confirm before it is sent.

**Architecture:** The phone (Expo) records audio and POSTs it to `callusta-backoffice` `/api/agents/intake` over LAN or ngrok. The route runs these steps:
1. Check the guard: flag, demo token, production refusal and budget.
2. Transcribe the audio with the swappable transcriber.
3. Make one structured-output model call through `callModel` (OpenAI by default, swappable by env var).
4. Validate the result in code.
5. Log the run in memory.
6. Return a draft.

The phone pre-fills HomeScreen and the driver taps confirm. Only then does the existing `requestHelp()` run. There is no agent framework.

**Tech Stack:** Next.js 16.3 route handlers, plain `fetch` to the OpenAI API (no SDK dependency; the same code talks to any OpenAI-compatible server such as Ollama or Groq), Expo 58 + `expo-audio`, TypeScript, assert-based `npx tsx` test scripts (the existing pattern, see `callusta-app/src/lib/money.test.ts`).

**Spec:** `docs/superpowers/specs/2026-11-06-ai-agents-design.md` (§3, §4, §5.1, §5.4)

**Out of scope (next plans):**
- Plan 2: itemised quote form + voice-to-quote (§5.2). We are building the simple itemised form now, with no versioning and no 25% hold.
- Plan 3: job-status assistant (§5.3).

## Global Constraints

- Everything sits behind `AGENTS_ENABLED` (server) and `EXPO_PUBLIC_AGENTS_ENABLED` (app). Both default off. With the flags off, the app behaves exactly as today.
- No route writes a job, quote, approval or payment. Agents return drafts. `requestHelp()` runs only after the driver taps confirm.
- No AI key in the mobile app. `OPENAI_API_KEY` (and any `LLM_API_KEY`) lives only in `callusta-backoffice/.env.local`.
- Every request must carry the header `x-agents-token: <AGENTS_DEMO_TOKEN>`.
- The routes return 503 when `NODE_ENV=production`. Supabase auth is not wired yet.
- `AGENT_DAILY_BUDGET_USD` is one global cap. When it is exceeded, return a `fallback` response.
- Limits: audio ≤ 2 min, text ≤ 2000 chars, end-to-end timeout 20 s, then fallback.
- Model provider: `LLM_PROVIDER=openai` (default) or `openai-compatible` (`LLM_BASE_URL`, `LLM_API_KEY`). Model: `process.env.AGENT_MODEL_INTAKE ?? "gpt-4.1-mini"`; check the current OpenAI model list before relying on a name. Structured output via `response_format: {type:"json_schema", json_schema:{name, strict:true, schema}}`. Check `message.refusal` and `finish_reason` before parsing. The `anthropic` provider from spec §4.3 is **not built** in this plan; add it only if the evaluation asks for it.
- Speech-to-text: `STT_PROVIDER=openai` (default, `STT_MODEL` default `gpt-4o-mini-transcribe`) or `hosted-whisper` (Groq). Both use the same OpenAI-compatible `/audio/transcriptions` code path. `local-whisper` is deferred to a later plan.
- `KEEP_AUDIO=false` by default: the audio is never written to disk after transcription.
- Before writing route handlers, read `callusta-backoffice/node_modules/next/dist/docs/`. Before adding recording, read the Expo 58 `expo-audio` docs.
- Every new UI string goes in all five locales: `tr`, `en`, `ar`, `ru`, `fa`.

## Review Focus

1. **The model returns a category or subcategory that is not in `issues.ts`, or a subcategory from the wrong category.** Code must null it, never pass it through (Task 4 test `rejects_foreign_subcategory`).
2. **The driver types first, then uses voice.** A draft must not overwrite a non-empty description the driver already typed. Append instead (Task 6 test `mergeDraft_keeps_typed_text`).
3. **`injury` or `fire_smoke` is flagged.** The 112 banner shows before the summary card, and the safety flags win even if the model marks `service_type: repair` (Task 4 test `safety_flags_survive`; Task 6 manual check).
4. **The server is unreachable or slow (phone off the LAN, ngrok down).** The client times out at 20 s, shows a toast and keeps the form untouched (Task 6 test `client_timeout_returns_fallback`).
5. **More than 2 follow-up questions, or follow-ups on the second call.** Trim to 2 on the first call and force 0 on the merge call (Task 4 test `followups_capped`).

---

### Task 1: Agent guard + proxy exclusion

**Files:**
- Modify: `callusta-backoffice/src/proxy.ts` (treat `/api/agents` as public)
- Create: `callusta-backoffice/src/lib/agents/guard.ts`
- Create: `callusta-backoffice/.env.example` (or append to it if it exists)
- Test: `callusta-backoffice/src/lib/agents/guard.test.ts`

**Interfaces:**
- Produces: `checkGuard(headers: Headers, env?: NodeJS.ProcessEnv): { ok: true } | { ok: false; status: 401 | 403 | 503; reason: string }`
- Produces: `budgetLeft(spentTodayUsd: number, env?): boolean`

- [ ] **Step 1: Write the failing test.** Use `node:assert`. Cases:
  - `AGENTS_ENABLED` unset → 503 "disabled"
  - `NODE_ENV=production` → 503 "production"
  - missing or wrong `x-agents-token` → 401
  - correct token → ok
  - `budgetLeft(4.99, {AGENT_DAILY_BUDGET_USD:"5"})` → true
  - `budgetLeft(5, …)` → false
  - unset budget defaults to `"2"`
- [ ] **Step 2: Run the test.** `npx tsx src/lib/agents/guard.test.ts`. Expect FAIL (module not found).
- [ ] **Step 3: Implement `guard.ts`.** Compare the token with `crypto.timingSafeEqual`. Add `"/api/agents"` to `PUBLIC_PATHS` in `proxy.ts`. Write `.env.example` with these keys: `AGENTS_ENABLED=false`, `AGENTS_DEMO_TOKEN=`, `LLM_PROVIDER=openai`, `OPENAI_API_KEY=`, `LLM_BASE_URL=`, `LLM_API_KEY=`, `AGENT_DAILY_BUDGET_USD=2`, `AGENT_MODEL_INTAKE=gpt-4.1-mini`, `STT_PROVIDER=openai`, `STT_MODEL=gpt-4o-mini-transcribe`, `GROQ_API_KEY=`, `KEEP_AUDIO=false`.
- [ ] **Step 4: Run the test.** Expect PASS, plus `npm run lint` clean.
- [ ] **Step 5: Commit.** `feat(agents): guard + proxy exclusion`

### Task 2: Run log (in-memory `agent_runs`) + decision endpoint

**Files:**
- Create: `callusta-backoffice/src/lib/agents/runLog.ts`
- Create: `callusta-backoffice/src/app/api/agents/runs/[id]/decision/route.ts`
- Test: `callusta-backoffice/src/lib/agents/runLog.test.ts`

**Interfaces:**
- Produces: `type AgentRun` with exactly the spec §4.5 fields (camelCase).
- Produces: `logRun(r: Omit<AgentRun,'id'|'createdAt'|'humanDecision'>): AgentRun`
- Produces: `setDecision(id: string, d: 'confirmed'|'edited'|'discarded'): boolean`
- Produces: `spentTodayUsd(now?: Date): number`
- Produces: `costUsd(model: string, inTok: number, outTok: number): number` (a price table per model; take the prices from the provider's current pricing page, not from memory; unknown model gives 0 plus a `price_unknown` flag on the run; local/Ollama models give 0)

- [ ] **Step 1: Write the failing test.**
  - `logRun` returns an id and `humanDecision: null`.
  - `setDecision` with an unknown id → false.
  - `spentTodayUsd` sums only today's runs.
  - Runs older than 90 days are pruned on `logRun`.
- [ ] **Step 2: Run the test.** `npx tsx src/lib/agents/runLog.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement.** Store runs in a module-level array (`ponytail: in-memory, becomes a migration with Supabase`). The route is `POST {decision}`: check the guard, validate the enum, return 204 or 404.
- [ ] **Step 4: Run the test.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(agents): in-memory run log + decision endpoint`

### Task 3: Providers: `transcribe` + `callModel` (OpenAI default, swappable)

**Files:**
- Create: `callusta-backoffice/src/lib/agents/transcribe.ts`
- Create: `callusta-backoffice/src/lib/agents/callModel.ts`
- Test: `callusta-backoffice/src/lib/agents/providers.test.ts`

**Interfaces:**
- Produces: `transcribe(audio: Blob, opts: { hintLanguage?: string; durationSec: number }): Promise<{ text: string; language: string; confidence?: number; durationSec: number }>`. Throws `ProviderError('too_long'|'provider'|'http')`. `durationSec` comes from the app's recorder because `gpt-4o-*-transcribe` returns no duration. `language` = the hint, or the provider's value when it returns one.
- Produces: `callModel(p: { agent: 'intake'|'quote'|'status'; system: string; user: string; schemaName: string; schema: object }): Promise<{ json: unknown; usage: { in: number; out: number }; model: string; refused: boolean }>`. Throws `ProviderError('provider'|'http'|'bad_json')`.

- [ ] **Step 1: Write the failing tests.** Stub `fetch` and capture the request.
  - `stt_openai`: posts multipart to `https://api.openai.com/v1/audio/transcriptions` with `model=gpt-4o-mini-transcribe`, `Authorization: Bearer $OPENAI_API_KEY`, and `language` when a hint is given. It maps `{text}`.
  - `stt_groq`: with `STT_PROVIDER=hosted-whisper`, it posts to `https://api.groq.com/openai/v1/audio/transcriptions` with `model=whisper-large-v3-turbo` and `GROQ_API_KEY`.
  - `stt_too_long`: `durationSec: 121` throws `too_long` without calling `fetch`.
  - `llm_openai_body`: posts to `https://api.openai.com/v1/chat/completions`. The body has `model` from `AGENT_MODEL_INTAKE` (default `gpt-4.1-mini`), `response_format.type === "json_schema"` and `json_schema.strict === true`. It returns parsed `json` and `usage` from `prompt_tokens`/`completion_tokens`.
  - `llm_compatible`: with `LLM_PROVIDER=openai-compatible` and `LLM_BASE_URL=http://localhost:11434/v1`, it posts to `http://localhost:11434/v1/chat/completions` using `LLM_MODEL`.
  - `llm_refusal`: `choices[0].message.refusal` set gives `{refused:true, json:null}`. `finish_reason === "length"` throws `bad_json`.
  - A non-2xx response throws `http`. The error message never contains the API key.
- [ ] **Step 2: Run the tests.** `npx tsx src/lib/agents/providers.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement.** Use plain `fetch` with one `baseUrl`/`key` lookup per provider and a shared POST code path. Unknown provider throws `provider`.
- [ ] **Step 4: Run the tests.** Expect PASS. Manual check with a real key: a one-off `npx tsx` call to `callModel` with a tiny `{ok:boolean}` schema returns `{ok:true}`.
- [ ] **Step 5: Commit.** `feat(agents): swappable STT and model providers (OpenAI default)`

### Task 4: Intake core (prompt, schema, code validation)

**Files:**
- Create: `callusta-backoffice/src/lib/agents/intake.ts`
- Create: `callusta-backoffice/src/lib/agents/issues.ts`. This is a copy of the ids from `callusta-app/src/data/issues.ts`, with a comment saying to keep them in sync. The apps share no package. `ponytail:` shared package when a monorepo exists.
- Test: `callusta-backoffice/src/lib/agents/intake.test.ts`

**Interfaces:**
- Consumes: `costUsd` (Task 2), `callModel` (Task 3).
- Produces:
  ```ts
  type SafetyFlag = 'blocking_traffic'|'fire_smoke'|'highway_shoulder'|'injury'|'hazardous_load';
  type IntakeDraft = {
    category: string|null; subcategory: string|null;
    descriptionTr: string; descriptionOriginal: string;
    canMove: 'yes'|'no'|'unknown';
    serviceType: 'repair'|'tow_only'|'tow_and_repair';   // the app's RequestType values
    safetyFlags: SafetyFlag[]; landmark: string|null;
    truckDetails: { make?: string; model?: string; plate?: string } | null;
    uncertainFields: string[]; followUpQuestions: string[];
    needs112: boolean;                                   // computed in code
  };
  runIntake(
    input: { text: string; language: string; previous?: IntakeDraft; answers?: string[] },
    model: typeof callModel = callModel,   // tests inject a fake
  ): Promise<{ draft: IntakeDraft; usage: { in: number; out: number }; model: string }>
  ```

- [ ] **Step 1: Write the failing tests.** Use a fake `callModel` that returns canned JSON.
  - `rejects_foreign_subcategory`: `{category:'tire', subcategory:'alternator'}` → `subcategory === null`. An unknown category → both null.
  - `safety_flags_survive`: `safetyFlags:['injury']` → `needs112 === true`. Unknown flag strings are dropped.
  - `followups_capped`: 4 questions → 2. With `previous` + `answers` → 0.
  - `prompt_has_no_price`: the `schema` the fake `callModel` receives has no property key matching `/price|amount|cost/`.
  - `stop_reason_refusal`: when the fake returns `refused: true`, it throws `IntakeError('refused')`.
  - `off_topic`: the schema has `offTopic: boolean`. When it is true, it throws `IntakeError('off_topic')`, and the route (Task 5) returns `{status:'fallback', reason:'off_topic'}`. The app then shows the fixed polite refusal (`agent.offTopic`) plus the manual form (spec §4.4).
- [ ] **Step 2: Run the tests.** `npx tsx src/lib/agents/intake.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement.** Make one `callModel({agent:'intake', ...})` call with a strict JSON schema whose enums come from `issues.ts`. Strict mode means every property is `required`, nullable ones are typed `["string","null"]`, and `additionalProperties:false`. The system prompt is Turkish-first and says:
  - Extract only. Never invent facts.
  - Ask at most 2 follow-up questions, in the driver's language.
  - `descriptionTr` is a plain Turkish summary for the usta.

  For a merge call, put `previous` + `answers` in the user turn. Validate everything listed in Step 1 after parsing. Treat the transcript as data and wrap it in `<driver_message>` tags.
- [ ] **Step 4: Run the tests.** Expect PASS.
- [ ] **Step 5: Commit.** `feat(agents): intake extraction with code-side validation`

### Task 5: `/api/agents/intake` route

**Files:**
- Create: `callusta-backoffice/src/app/api/agents/intake/route.ts`
- Test: manual curl (route glue only, the logic is tested in Tasks 1–4)

**Interfaces:**
- Consumes: `checkGuard`, `budgetLeft`, `spentTodayUsd`, `logRun`, `transcribe`, `runIntake`.
- Produces: `POST /api/agents/intake`. The input is either:
  - multipart (`audio` file, `language`, `lat`, `lng`, `accuracy`), or
  - JSON `{ text, language, lat?, lng?, accuracy?, previous?, answers? }`.

  The response is one of:
  - `{ status:'ok', runId, draft: IntakeDraft, transcript }`
  - `{ status:'fallback', runId?, reason }` (HTTP 200)
  - a guard error status.

- [ ] **Step 1: Implement.**
  - Guard first, then budget, then the text length check (≤ 2000).
  - Wrap transcribe + `runIntake` in `Promise.race` with a 20 s timeout.
  - Every outcome calls `logRun` with status `ok|fallback|error|refused`. `flags` = the safety flags plus `low_confidence` when STT confidence < 0.6.
  - Never echo stack traces.
- [ ] **Step 2: Verify the route.**
  - With `AGENTS_ENABLED=true` and a key set, run `npm run dev`, then:
    `curl -s -H "x-agents-token: $T" -H "content-type: application/json" -d '{"text":"Gebze gişelerden sonra sağ şeritte kaldım, lastik patladı, arkadan duman yok","language":"tr"}' localhost:3000/api/agents/intake`
    Expected: `status:"ok"`, `category:"tire"`, `subcategory:"blowout"`, `needs112:false`, and a landmark containing "Gebze".
  - Without the token → 401.
  - With `AGENTS_ENABLED` unset → 503.
  - A Russian text about smoke and an injured driver → `needs112:true`, plus a Turkish `descriptionTr`.
- [ ] **Step 3: Commit.** `feat(agents): intake route`

### Task 6: App: agents client + mic button + follow-ups + summary card

**Files:**
- Modify: `callusta-app/package.json` (`npx expo install expo-audio`), `callusta-app/app.json` (microphone permission strings)
- Create: `callusta-app/src/lib/agentsClient.ts`
- Create: `callusta-app/src/components/IntakeAssistant.tsx` (mic button, recording state, follow-up questions, summary card, 112 banner, consent line on first use)
- Modify: `callusta-app/src/screens/HomeScreen.tsx` (render `IntakeAssistant` next to the description field when the flag is on; apply the draft)
- Modify: `callusta-app/src/i18n/{tr,en,ar,ru,fa}.ts` (`agent.*` keys)
- Test: `callusta-app/src/lib/agentsClient.test.ts`

**Interfaces:**
- Consumes: the `/api/agents/intake` contract (Task 5) and `/api/agents/runs/[id]/decision` (Task 2).
- Produces:
  - `agentsEnabled(): boolean`
  - `postIntake(body: FormData | object, timeoutMs = 20000): Promise<IntakeResponse>`. It never throws. Network errors and timeouts both return `{status:'fallback', reason:'network'|'timeout'}`.
  - `reportDecision(runId, decision): Promise<void>` (fire and forget)
  - `mergeDraft(form: {description; selected; subissue; blockingTraffic; mobility; requestType}, draft): sameShape`. It is pure.

- [ ] **Step 1: Write the failing tests.**
  - `mergeDraft_keeps_typed_text`: typed `"x"` + draft `"y"` → `"x\ny"`. Empty typed text → `"y"`.
  - `blocking_traffic` in `safetyFlags` → `blockingTraffic: true`.
  - `canMove:'no'` → `mobility:'immobile'`.
  - `client_timeout_returns_fallback`: with a stubbed `fetch` that never resolves and `timeoutMs=50` → `{status:'fallback', reason:'timeout'}`.
- [ ] **Step 2: Run the tests.** `npx tsx src/lib/agentsClient.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement.**
  - The client reads `EXPO_PUBLIC_AGENTS_URL` and `EXPO_PUBLIC_AGENTS_TOKEN` and uses `AbortController`.
  - `IntakeAssistant`:
    - Hold to record with `expo-audio`, with a hard stop at 120 s.
    - Upload as multipart with the app language + `driverPin`.
    - Show the follow-ups as chips plus a text box. Answering sends a JSON merge call.
    - When the draft arrives:
      - If `needs112`, show a full-width `tel:112` banner first.
      - Show the summary card with category, description, flags and landmark, plus **Onayla** (apply `mergeDraft`, report `confirmed` or `edited` if the user changes fields afterwards, which is simplified to `confirmed` on apply) and **Vazgeç** (report `discarded`).
    - Applying only fills the form. The driver still taps the existing REQUEST HELP button. That tap is the confirm, and `requestHelp()` stays untouched.
    - On fallback, toast `agent.fallback` and leave the form as it was.
  - Follow the sol-redesign design system and existing `ui.tsx` components.
- [ ] **Step 4: Run the tests.** Expect PASS, plus `npx tsc --noEmit` clean.
- [ ] **Step 5: Manual check on the phone (Expo Go over LAN).**
  - Flags off: HomeScreen is identical to before.
  - Flags on:
    - A Turkish voice note fills the form.
    - Switch to the Arabic UI; an Arabic voice note gives Arabic follow-ups and a Turkish description.
    - "yaralı var, kabinden duman çıkıyor" ("someone is injured, smoke is coming from the cab") shows the 112 banner first.
    - Laptop server stopped → a toast and the form is unchanged.
- [ ] **Step 6: Commit.** `feat(app): Yol Asistanı voice intake behind flag`

### Task 7: Usta sees the Turkish summary + flags

**Files:**
- Modify: `callusta-app/src/data/fixtures.ts`. `CurrentRequest` gains `descriptionTr?: string` and `safetyFlags?: string[]`, and the reset function clears them.
- Modify: `callusta-app/src/data/jobsRepository.ts` (`requestHelp` copies them onto the job)
- Modify: `callusta-app/src/screens/MechanicJobScreen.tsx` (show `descriptionTr` when present, else the description; flags as chips)
- Modify: i18n `agent.flag.*` keys in 5 locales

- [ ] **Step 1: Implement.** HomeScreen's submit copies the applied draft's `descriptionTr`/`safetyFlags` into `currentRequest`. With no draft they stay undefined, and screens fall back as today.
- [ ] **Step 2: Verify.** `npx tsc --noEmit` is clean. Manual check: submit a Russian voice request, switch to the mechanic role in the demo menu, and the job card shows the Turkish summary plus the flag chips.
- [ ] **Step 3: Commit.** `feat(app): mechanic card shows agent Turkish summary and safety flags`

### Task 8: Record the decision + evaluation script stub

**Files:**
- Modify: `docs/turkey/DECISIONS.md`. Add this entry: "2026-11-06: voice-to-quote and job-status assistant added to Phase 1 by founder; AI behind flags (spec 2026-11-06)."
- Create: `callusta-backoffice/scripts/eval-intake.ts`. It reads `eval/intake/*.json` (`{audioPath|text, expected:{category, canMove, serviceType, safetyFlags}}`), runs transcribe + `runIntake`, and prints category accuracy, safety recall, median latency and cost. It loops over the models given in `--models`. With `LLM_PROVIDER=openai-compatible` the same script tests a free local model (e.g. Ollama `qwen3:8b`).

- [ ] **Step 1: Implement.** Create the script and 3 hand-written text fixtures (TR tire, RU injury+smoke, AR brakes).
- [ ] **Step 2: Verify.** `npx tsx scripts/eval-intake.ts --models gpt-4.1-mini,gpt-4.1-nano` prints a table. The injury fixture shows safety recall 100%.
- [ ] **Step 3: Commit.** `chore(agents): record scope decision + intake eval script`
