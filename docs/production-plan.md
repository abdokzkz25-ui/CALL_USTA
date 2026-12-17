# Usta Çağır: Production Plan (2026-12-13)

This plan was written after the analysis and research done on 2026-12-10 and 2026-12-13.
Status: **implementation in progress.** Current rollout status is summarized below; architecture and deployment choices are being recorded as they are confirmed.

### Current rollout status (2026-12-17)

- **#1:** PR #4 is merged.
- **#2:** the hosted backup restore drill is still outstanding; `BACKUP_PASSPHRASE` was missing at last check. On 2026-12-17, at the owner's explicit direction, migrations `0029`–`0034` were applied sequentially to production through Supabase MCP. This bypassed the prior backup gate; complete and document the restore drill before further production schema changes.
- **#3:** public-demo safeguards are complete and validated.
- **#4:** Cloudflare is selected and authenticated, and `callusta.workers.dev` is confirmed. The Worker `https://call-usta-backoffice.callusta.workers.dev` was deployed on 2026-12-16 after a successful `cf deploy --dry-run`. Live smoke checks returned `/login` 200, `/signup` 200, redirected unauthenticated `/fleet` to `/login`, and confirmed `POST /api/agents/intake` returns 503 while agents are disabled. The deployment only binds the public Supabase URL and publishable key; no service-role, Groq, or push secret was deployed. Supabase Auth Site URL and its three redirect URLs were verified in the Dashboard; Google is enabled as a Supabase provider. The live OAuth initiation reached Google with the expected Supabase callback URI, but the Google Cloud client's authorized-URI setting and a complete sign-in remain unverified.
- **#5:** migrations `0029`–`0034` are applied in production. Hosted schema checks confirmed push token RLS, phase-2 RPCs/triggers, towing membership/truck schema, atomic claim/assignment RPCs, and the admin fleet-review column/policy. Migration `0034` preserves the existing `claim_job` tow path through the new assignment guard. Push delivery is not configured until the Worker endpoint and matching Vault secrets are added. The admin UI code is local and has not been deployed.

The basic hosted route smoke test passed; authentication and Google sign-in still need an end-to-end check. `workers.dev` is public and intended for personal or hobby projects rather than business-critical production. Production schema is now at the timestamped migration corresponding to local `0034`; local migration filenames match Supabase history before running `supabase db push`.

## 0. Where we are

- The original planning baseline was the demo commit `1232e4a` (2026-10-21), which removed Supabase. That is no longer the deployed backoffice state.
- The project uses Supabase with migrations `0001`–`0028` plus timestamped MCP migrations corresponding to local `0029`–`0034` applied.
- The backoffice uses real Supabase auth and is deployed to the Cloudflare Worker listed above. The separate public-demo mode remains opt-in.

## 1. Architecture decision

**Modular monolith, built as a BaaS-centric hybrid.**

| Considered | Verdict |
|---|---|
| Microservices | No. Cost and operations burden are too high for 1–2 developers. Startups widely report regretting going this way early. |
| Pure serverless functions | No. Real-time dispatch would have no persistent connections and would suffer cold starts. |
| Event-driven as the whole system | No. A message broker adds operations work. We use events *inside Postgres* instead. |
| Hexagonal | Yes, but **only at external-provider edges** (LLM, STT, payments, push, SMS, maps). The code already does this for the LLM and STT. |
| Separate FastAPI service | No. It would add a second language, a second deployment and duplicated auth. There is no Python-only workload. |
| **Chosen:** Supabase (Postgres + RLS + Auth + Storage + Realtime) + the Next.js app as the single server/BFF | Lowest cost, fewest deployment units, and fastest to launch. |

The deployment has 3 units: **Supabase**, the **Next.js web app/BFF** and the **Expo app** (built later).

Rules:
- **Job state machine:** it lives in Postgres, in `security definer` RPCs. Claiming a job is atomic: `UPDATE … WHERE status='open' RETURNING`. This avoids the double-dispatch bug Uber hit early on.
- **Events:** Postgres triggers write each event to a `domain_events`/outbox table. A pg_net webhook or cron then calls Next.js routes (for push and similar work).
- **Live location:** sent over Realtime **Broadcast**. Points are saved to the database only every 10–15 seconds while a job is active.
- **Chat:** a `messages` table protected by RLS, with Realtime updates.
- **Module boundaries:** modules call each other through exported functions or RPCs only, never by reading each other's tables. An ESLint import-boundary rule enforces this.

Modules (`src/modules/*` plus their table groups):
- identity (includes fleets and KYC)
- jobs
- dispatch
- location
- messaging (includes push and SMS)
- pricing
- payments
- agents
- reviews/trust
- fleet
- admin
- platform (outbox, audit, rate limits, flags)

When to extract a service later, only if one of these happens:
- More than 5,000 concurrent Realtime clients, or more than 2,000 location writes per second.
- LLM jobs exceed the function time limits.
- A payment or PCI requirement forces isolation.
- The team grows past 5–6 engineers.

## 2. API plan (both clients)

**(a) Direct to Supabase, under RLS.** Both the mobile app and the web use the same calls.
- **PostgREST tables:** profiles, vehicles, jobs, quotes, messages, ratings, rate_cards, push_tokens.
- **RPCs:**
  - `rpc_nearby_jobs`
  - `rpc_claim_job`
  - `rpc_accept_quote`
  - `rpc_decide_run`
  - `rpc_my_ai_quota`
  - `set_initial_role` (one-time role choice after Google sign-in; only driver, mechanic or towing company)
  - `create_fleet` (already exists)
- **Realtime:** `jobs:driver=<uid>`, `jobs:nearby`, `quotes:job=<id>`, `messages:job=<id>`, and broadcast `loc:job=<id>`.
- **Storage:** private buckets `job-media` and `usta-docs`, accessed through signed URLs. **There is never an audio bucket.**

**(b) Next.js route handlers.** All take `Authorization: Bearer <supabase access_token>`, verified with `auth.getUser`. This replaces the demo token and the production block in `guard.ts`.

| Route | Auth | Limit | maxDuration |
|---|---|---|---|
| POST `/api/agents/intake` (text or audio) | JWT | 20 per user per day, 5 per minute | 30s |
| POST `/api/agents/transcribe` | JWT | 200 per mechanic per day, 20 per minute | 20s |
| POST `/api/agents/runs/[id]/decision` | JWT | 60 per minute | 10s |
| POST `/api/push/register` | JWT | 10 per minute | 10s |
| POST `/api/push/send` | server secret or DB webhook signature | internal | 30s |
| POST `/api/payments/webhook` | provider HMAC, idempotent on event id | none | 30s |
| GET `/auth/callback` | OAuth code exchange | per IP | 10s |
| GET `/api/health` | none | none | 5s |

When a user's quota runs out, the agent routes return `{status:"fallback",reason:"quota"}`. The app already falls back to the manual form in that case.

## 3. AI / voice plan (Groq, free tier first)

| Task | Primary | Fallback |
|---|---|---|
| STT (speech to text, Turkish) | Groq `whisper-large-v3-turbo`, `language=tr` | `whisper-large-v3`, then Cloudflare Workers AI Whisper |
| Intake (structured JSON) | Groq `openai/gpt-oss-120b`, strict schema | `gpt-oss-20b` (separate quota), then a paid OpenAI-compatible model |
| Usta Bot conversation | `gpt-oss-20b` | `qwen3.8-27b`, then OpenRouter free (masked text only) |
| TTS (text to speech) | `expo-speech` on the device (free, works offline, no data leaves the phone) | none. Groq has no Turkish TTS. |

**Free-tier capacity:**
- STT allows about 1,400 intakes per day.
- **The LLM is the bottleneck:** 200,000 tokens per day per model is about 100 intakes per day per model, or about 250 per day spread across 3 models. The limit of 8,000 tokens per minute means bursts will hit 429 errors.
- Move to Groq Developer (pay-as-you-go) at about 80 intakes per day. It costs about **$0.001 per intake**, so 1,000 intakes per day is about $1 per day.

**Code changes:**
- Add an ordered `LLM_CHAIN` that is retried on 429 or 5xx (in `callModel.ts`).
- Fix the stale prices in `runLog.ts`: gpt-oss-120b is now $0.33 / $0.71 per 1M tokens.
- Charge unknown models at a high default price instead of 0.
- Replace the in-memory `runLog.ts` with Postgres tables `agent_runs` and `ai_quota`, using an atomic upsert. The daily budget becomes the sum of `cost_usd` for today. A pg_cron job deletes runs older than 30 days.

**KVKK safeguards:**
- Audio is never stored (`KEEP_AUDIO=false`).
- Before sending text to the LLM **and** before storing it, mask plates (`[PLAKA]`), phone numbers (`[TEL]`), TCKN numbers and email addresses.
- Ask for explicit consent for voice processing.
- Disclose transfers abroad (Supabase in the EU, Groq in the US) in the aydınlatma metni.
- Never send user data to Gemini's free tier, which trains on that data.
- Remove the `console.log` calls that log transcripts (`IntakeAssistant.tsx`, `UstaHandsFree.tsx`).

## 4. Free stack: web first

| Need | Pick | Free limit / catch |
|---|---|---|
| Web + BFF hosting | **Cloudflare Workers, initial target `workers.dev`** | Owner chose Cloudflare and no custom-domain purchase. The `workers.dev` URL is public by default and Cloudflare describes it for personal/hobby, non-business-critical sites; confirm suitability before commercial production. Cloudflare currently recommends vinext (beta) for Next.js; run its compatibility check first, with OpenNext as fallback if vinext is incompatible. Recheck Workers limits and commercial-use terms before launch. |
| Database / auth / storage | Supabase Free, **Frankfurt** | 500 MB database, 50k monthly active users, 1 GB storage, 5 GB egress, about 200 Realtime connections. It **pauses after 7 days idle** and has **no backups**. Fix both with a GitHub Actions keep-alive and a `pg_dump` cron. Move to Pro ($25/month) when Realtime connections or backups start to matter. |
| Auth email | Resend, used as SMTP in Supabase | 3,000 emails per month, 100 per day |
| Login | Google OAuth + email. Apple sign-in later, when iOS ships. | Free. SMS OTP through Netgsm comes later, because each SMS costs money and it needs a company. |
| Maps | MapLibre + **OpenFreeMap** (no key) | The mobile app moves to `@maplibre/maplibre-react-native`, which needs a dev build and no Google key |
| Push | Expo Push + FCM | Free |
| Errors / analytics / uptime | Sentry Developer, PostHog (EU), UptimeRobot | Free |
| CI/CD | GitHub Actions | Linux runners only |
| Payments | **Cash on site at launch.** Later, iyzico Pazaryeri (sub-merchant). | Stripe does not support Turkish merchants. iyzico needs a şahıs or limited şirket. |
| Domain | No custom domain for initial hosted testing; use the account's `workers.dev` subdomain | No domain purchase; URL is public unless protected |

**Cost:**
- For initial hosting: target **$0 per month** on Cloudflare Free, with no custom-domain purchase. Verify current limits and suitability before commercial production.
- At about 1,000 users: $0–25 per month. The first upgrade will be Supabase Pro.
- Later, for the stores: Apple $99 per year, Google Play $25 one-time.

## 5. CI/CD

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`, `Aymen-USTA` (the default branch), and feature branches. The `Aymen-USTA` push-trigger change is local and must be merged before relying on CI for direct pushes there.
1. `npm ci`, then lint, then `tsc --noEmit`, then build, for both apps.
2. The backoffice Worker is deployed at `https://call-usta-backoffice.callusta.workers.dev`. The vinext Worker build and normal Next.js build, tests, lint, and typecheck passed. Basic live route checks passed; a complete user sign-in remains to be verified.
3. The `migrate` workflow is manually dispatched against the selected branch and needs approval in the `production` environment. It runs `supabase link` and `supabase db push`.
4. `cron.yml` is present on the default branch and runs weekly. It performs a Supabase keep-alive query and an encrypted logical backup uploaded as a private GitHub Actions artifact. The backup remains blocked until `BACKUP_PASSPHRASE` is configured.
5. Mobile builds come later, using EAS or `eas build --local`.

## 6. Execution order

| Phase | Work | Needs |
|---|---|---|
| 0 (no credentials) | Branch `feat/production-rewire`. Migration 0025 (`agent_runs`, `ai_quota`, `role_chosen` + `set_initial_role`, `domain_events`). JWT guard. DB-backed run log. LLM chain + prices + PII masking. Remove PII logs. `.env.example` files. CI workflow. Security headers + `metadataBase`. | none |
| 1 (web first) | Bring back the Supabase clients (`@supabase/ssr`) in the back office. Real login (email + Google) and `/auth/callback`. Replace demo db with Supabase. Apply migrations. RLS tests with 2 users. Deploy to Cloudflare. | Supabase + Google + Cloudflare + Resend |
| 2 (app) | Bring back supabase-js in the app (SecureStore session). Google sign-in. Replace demoDb/jobsRepository. Move to MapLibre. Expo push. | Expo account |
| 3 (launch) | KVKK texts. Sentry and PostHog. Paid Groq once over 80 intakes per day. iyzico. Store builds. | company + store accounts |

## 7. What the owner must provide

**Now (Phase 1, all free):**
1. **Supabase**:
   - The project URL and public anon key are already in the ignored local `.env.local`; do not paste keys or tokens into chat.
   - Keep the service-role key server-only. It is intentionally not included in the initial Worker configuration.
   - Verified in Supabase Auth URL Configuration on 2026-12-16: Site URL `https://call-usta-backoffice.callusta.workers.dev`; allowed redirects `http://localhost:3000/auth/callback`, `https://call-usta-backoffice.callusta.workers.dev/auth/callback`, and `https://call-usta-backoffice.callusta.workers.dev/auth/callback?next=/reset-password`. The account root `https://callusta.workers.dev` is not the deployed Worker host. Separately verify in Google Cloud Console that the Web OAuth client allows `https://kpsvgvwamfhzhqbyflvd.supabase.co/auth/v1/callback`; Supabase provider enablement does not confirm this Google-side setting.
2. **Google Cloud**:
   - Supabase's Google provider is enabled and the live OAuth start redirects to Google. Verify in the Web OAuth client that the authorized redirect URI is exactly `https://kpsvgvwamfhzhqbyflvd.supabase.co/auth/v1/callback`.
   - Keep the OAuth client secret in Supabase/provider settings; never paste it into chat.
3. **Cloudflare**:
   - The account and CLI are already authenticated; the account's `workers.dev` subdomain is `callusta.workers.dev`. The deployed Worker hostname includes its configured name (`call-usta-backoffice.callusta.workers.dev`); no API token is needed.
   - No custom domain is planned for the initial hosted test.
4. **Resend**: deferred. Resend requires a verified sending domain; decide whether Supabase's default Auth email sender is acceptable for initial testing without buying a domain.
5. **Groq**: the key is present locally but is intentionally not sent to Cloudflare; AI routes are disabled for the first deployment.
6. **GitHub**: add `BACKUP_PASSPHRASE` to Actions secrets for `AYMENsl25/CALL_USTA`. Generate it locally (for example `openssl rand -base64 32`) and save it in a password manager; do not paste it into chat. The anon key, access token, and database password are already configured.
7. **Decisions**:
   - Confirm `workers.dev` is acceptable for initial testing; revisit before business-critical or commercial production.
   - The bundle ID (for example `com.ustacagir.app`).
   - Confirm "cash on site" for launch.

**Later:**
- Sentry DSN.
- PostHog key (EU).
- Expo access token.
- Firebase `google-services.json`.
- Android and iOS OAuth client IDs (Android also needs the SHA-1).
- Apple Developer account and Google Play account.
- iyzico merchant keys.
- Netgsm account.

## 7b. Additions from the resource-library audit (2026-12-13)

The library supports the architecture (Fundamentals of Software Architecture, DDIA, Twelve-Factor). The gaps it found are in practice, not structure.

**P0. Fold these into Phase 0 and Phase 1:**
- **Timeouts and fallback:** add `AbortSignal.timeout` to `callModel.ts:18` (8s) and `transcribe.ts:24` (15s). `LLM_CHAIN` skips a provider for 60s after it fails, as a simple circuit breaker (*Release It!*).
- **Agent tests:** Vitest tests for the guard, PII masking, `LLM_CHAIN`, and 5–10 prompt-injection utterances. The repo already has `providers.test.ts`.
- **RLS tests:** check that one user cannot read or write another user's rows on `jobs`, `messages`, `quotes`, `push_tokens` and `agent_runs`. These run in CI on every migration PR.
- **`security definer` RPCs:** every one gets `set search_path = ''` and its grants are reviewed.
- **CI security checks:** `npm audit --omit=dev`, Dependabot and gitleaks.
- **Rate-limit counters:** stored in Postgres (platform module), not in memory.
- **Threat model** for `/api/agents/*`: injection through the transcript, cost exhaustion, and one user reading another user's runs. It goes in `docs/threat-model.md`.
- **Backup check:** do one restore drill of the `pg_dump` on a scratch project before launch, and alert when the cron job fails.

**P1:**
- **Decision records:** `docs/adr/` with ADR-001 (architecture), 002 (Cloudflare or Render), 003 (Postgres outbox), 004 (cash at launch).
- **Request validation:** a zod schema for each route handler, plus one shared error format.
- **Upload rules for `job-media`:** allowed MIME types and a 10 MB limit.
- **Indexes:** a GiST index for the nearby-jobs query, and a partial index on unprocessed `domain_events`.
- **CI migration smoke test:** apply every migration to an empty local Supabase, then run the RLS tests.
- **Half-page runbook:** Supabase paused, a storm of Groq 429s, rollback by forward migration.
- **Turkish intake eval set** (about 30 utterances) to run before any model swap.
- **Logs:** structured JSON with a request id and no raw PII.

**P2:**
- C4 diagram.
- Account deletion, plus retention rules for location and chat data (KVKK).
- SLOs: p95 intake under 8s, 99% success.
- Playwright smoke test.
- Degraded-mode table for each external dependency.
- ASVS Level 1 self-check.

## 8. To verify before relying on it

Checked 2026-12-13 against vendor pages. Items marked UNVERIFIED could not be confirmed. Nothing was guessed.

| item | plan said | verified value | source URL | checked date |
|---|---|---|---|---|
| Groq free RPM/RPD/TPM/TPD: whisper-large-v3-turbo | Not stated. STT allows about 1,400 intakes/day | 20 RPM, 2K RPD, 7.2K audio-s/hour, 28.8K audio-s/day. Page says these are Developer-plan base limits, so free-tier values UNVERIFIED | https://console.groq.com/docs/rate-limits | 2026-12-13 |
| Groq free RPM/RPD/TPM/TPD: whisper-large-v3 | Fallback, no numbers | Same as turbo: 20 RPM, 2K RPD, 7.2K/28.8K audio-s. Free-tier values UNVERIFIED | https://console.groq.com/docs/rate-limits | 2026-12-13 |
| Groq free RPM/RPD/TPM/TPD: openai/gpt-oss-120b | 8K TPM, 200K TPD | 30 RPM, 1K RPD, 8K TPM, 200K TPD. Developer-plan base per page; free-tier values UNVERIFIED | https://console.groq.com/docs/rate-limits | 2026-12-13 |
| Groq free RPM/RPD/TPM/TPD: openai/gpt-oss-20b | Separate quota (no numbers) | 30 RPM, 1K RPD, 8K TPM, 200K TPD. Same caveat | https://console.groq.com/docs/rate-limits | 2026-12-13 |
| Groq free RPM/RPD/TPM/TPD: qwen | qwen3.8-27b (no numbers) | qwen/qwen3.8-27b: 30 RPM, 1K RPD, 8K TPM, 200K TPD. Same caveat | https://console.groq.com/docs/rate-limits | 2026-12-13 |
| Groq pay-as-you-go: gpt-oss-120b | $0.33 / $0.71 per 1M tokens | $0.33 input, $0.71 output, $0.17 cached input per 1M. Matches plan | https://console.groq.com/docs/model/openai/gpt-oss-120b | 2026-12-13 |
| Groq pay-as-you-go: gpt-oss-20b | Not in plan | $0.17 input, $0.36 output, $0.09 cached input per 1M | https://console.groq.com/docs/model/openai/gpt-oss-20b | 2026-12-13 |
| Groq pay-as-you-go: Whisper per hour | Not in plan | $0.04 per hour (turbo page). whisper-large-v3 price UNVERIFIED | https://console.groq.com/docs/model/whisper-large-v3-turbo | 2026-12-13 |
| Groq free tier: commercial use allowed | Unknown (open question) | UNVERIFIED. Groq Terms of Use exclude cloud services and defer to the Groq Services Agreement, which was not retrieved. Third-party sources conflict on free-tier data use | https://groq.com/terms-of-use | 2026-12-13 |
| Supabase Free: database size | 500 MB | 500 MB per project | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: MAU | 50k | 50,000 MAU | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: storage | 1 GB | 1 GB | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: egress | 5 GB | 5 GB, plus 5 GB cached egress | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: Realtime concurrent connections | About 200 | 200 peak concurrent connections | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: Realtime messages | Not in plan | 2 million per month. No per-second figure published | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: Edge Function invocations | Not in plan | 500,000 per month | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: pause after inactivity | 7 days idle | Paused after 1 week of inactivity. Matches plan | https://supabase.com/pricing | 2026-12-13 |
| Supabase Free: backups | None. Fix with pg_dump cron | Not included on Free. Supabase recommends regular CLI db dump exports. No Free retention period stated | https://supabase.com/docs/guides/platform/backups | 2026-12-13 |
| Cloudflare Workers Free: requests per day | Not in plan | 100,000 per day, resetting at midnight UTC | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-13 |
| Cloudflare Workers Free: CPU time | 10 ms | 10 ms CPU time per HTTP request. Matches plan | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-13 |
| Cloudflare Workers Free: bundle size | 3 MB | No compressed size limit. Free limit is 64 MiB uncompressed. Plan figure corrected | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-13 |
| Cloudflare Workers: commercial use allowed | OK | UNVERIFIED. Terms of service not retrieved | https://developers.cloudflare.com/workers/platform/limits/ | 2026-12-13 |
| OpenNext for Cloudflare: Next.js 16 | Not in plan | Supported (all minor and patch versions). Next.js 15 supported only at latest minor | https://opennext.js.org/cloudflare | 2026-12-13 |
| Vercel Hobby: commercial use | Non-commercial | UNVERIFIED. Hobby and fair-use pages (last updated 2026-11-12) do not state either way. Vercel Terms not retrieved | https://vercel.com/docs/plans/hobby | 2026-12-13 |
| Render free: sleep | Sleeps after 15 min idle | Spins down after 15 minutes without inbound traffic. Matches plan | https://render.com/docs/free | 2026-12-13 |
| Render free: Frankfurt region | Yes | UNVERIFIED. Page does not list regions for free services | https://render.com/docs/free | 2026-12-13 |
| GitHub Actions free: private-repo minutes | Minutes (no number in plan) | GitHub Free includes $12 of compute per month, expressed as money not minutes. Linux 2-core is $0.006/min, so about 2,000 min by our calculation (not stated by page) | https://docs.github.com/en/billing/concepts/product-billing/github-actions | 2026-12-13 |
| EAS Build free builds per month | Unknown | UNVERIFIED number. Page says free accounts get a limited quantity of low-priority builds, reset monthly | https://docs.expo.dev/billing/plans/ | 2026-12-13 |
| Stripe available to Türkiye merchants | Not supported | UNVERIFIED. Both Stripe pages failed to load (404, then unreachable) | https://docs.stripe.com/connect/supported-countries | 2026-12-13 |
| Turkish payment and SMS fees | Listed as to verify | Not checked (outside this card's brief) | N/A | 2026-12-13 |
