# Handoff: Phase 0 (Foundations) — 2026-12-13

Branch: `feat/production-rewire` (13 commits on top of `Aymen-USTA`, not pushed).
Status: **Done.** All 11 cards are closed. The final review found no P0 issues, and the P1 issues are fixed.

## Done
| Card | Commit | What |
|---|---|---|
| P0-01 | b61ccee | Branch, `.claude/agents/*` in the repo (`.gitignore` now excludes everything in `.claude` except `agents/`), the protocol and the plan |
| P0-02 | 3948341 | Plan §8 is now a table of verified vendor limits. The Cloudflare bundle limit is **64 MiB**, not 3 MB |
| P0-03 | 765697a | Migration 0025 (see below). It was reviewed, and 2 P1 issues were fixed |
| P0-04/05 | c08b2b4 | Supabase JWT guard, the RunStore port, per-user quota and rate limits, decisions limited to the run's owner. See below |
| P0-06 | 07a6aa9 | `LLM_CHAIN` fallback order, a 60-second circuit breaker, 8s (LLM) and 15s (STT) timeouts, and gpt-oss-120b priced at $0.33/$0.71. An unknown model is charged $5/$15 instead of 0 |
| P0-07 | 24c4650 | `mask.ts` replaces plates with `[PLAKA]`, phone numbers with `[TEL]`, TCKN with `[TCKN]` and emails with `[EPOSTA]` before text reaches the LLM or storage. The app's transcript `console.log` calls are removed |
| P0-08 | b353219 | 12 prompt-injection tests. Fixed a real bug: the user's text could close the `</driver_message>` tag. Also fixed masking of `(0212)` numbers |
| P0-09 | 79c4349 | `ci.yml` (lint, typecheck, test, build for both apps, audit, gitleaks, migration smoke test), `dependabot.yml` and `npm test` |
| P0-10 | c6fb5e5 | Security headers and CSP, `metadataBase`, and an `.env.example` in both apps |
| P0-11 | 2a8f56d, 7b5ff92 | `docs/adr/001-004`, `threat-model.md`, `runbook.md`, and the fixes from the final review (see below) |
| deps | 8b204d3, 2f05f5c | `next` 16.5.1. The back office has 0 prod vulnerabilities. The app has 0 high/critical (6 moderate remain) |

Final state: `npm test` (8 test files), `typecheck`, `lint` and `build` all pass in the back office. `tsc` passes in the app.

**Migration 0025:**
- Tables: `agent_runs`, `ai_quota`, `rate_limits`, `domain_events`, plus the new column `profiles.role_chosen`.
- RPCs:
  - `rpc_consume_ai_quota` and `rpc_rate_limit_hit` can only be called by `service_role`. They take an explicit `p_uid`, and the limits are hard-coded in the SQL.
  - `rpc_my_ai_quota` is for the user's own quota.
  - `set_initial_role` works once only, for driver, mechanic or towing_company, and only when the user has no fleet and is not anonymous.
- pg_cron retention: runs kept 30 days, domain events 7 days, quota rows 90 days.

**JWT guard, run store and quota (P0-04/05):**
- The guard sends a `fetch` to `/auth/v1/user` and rejects anonymous users.
- Demo mode: when no Supabase URL is set, requests run as a fixed demo user outside production. In production they get a 503.
- `RunStore` has a Postgres adapter (PostgREST with the service role) and an in-memory adapter.
- Quota and rate limits:
  - Rate limits per minute: intake 5, transcribe 20, decision 60. Hitting one returns 429.
  - Daily quota: intake 20, transcribe 200. Running out returns `{status:"fallback",reason:"quota"}`.
- Deciding on another user's run returns 404.
- The app now sends a Bearer token through the `getAccessToken()` stub (P2-01 will replace it).

**Final review fixes (7b5ff92):**
- Size caps: 413 for a body over 3 MB or audio over 2 MB, and text capped at 2000 characters before masking.
- The `language` value is validated.
- The global daily spend cap is `AGENT_GLOBAL_DAILY_USD` (default 5). Migration 0026 adds `rpc_spent_today_usd`.
- The `previous` value is now masked.
- Parse errors return 400, and an unavailable store returns a 503 that fails closed.
- HSTS no longer has `preload`.
- `create_fleet_self_serve` has its `search_path` pinned and resets the trusted-call flag.

## Decisions taken (deviations from the plan)
- **Tests use `tsx` with `node:assert`, not Vitest.** This matches the existing tests and needs no new framework. `tsx` was added as a devDependency.
- **The JWT is checked with `fetch`** instead of supabase-js, so Phase 0 adds no dependency. Phase 1 can switch to `@supabase/ssr`.
- **The quota and rate-limit RPCs can only be called by the service role.** The server verifies the JWT and then passes the uid itself. If clients could call these RPCs, they could choose their own limits.
- **`agent_runs.user_id` uses `on delete cascade`,** so that deleting an account also deletes that person's runs (KVKK).
- **Quota is used up before the AI call and is never refunded.** This was accepted on purpose.
- **Masked text is returned to the app.** A plate the driver says out loud comes back as `[PLAKA]`, so the plate field in the job form has to be typed by hand.

## Open (carry into Phase 1)
- **0025 and 0026 have never been run on a database.** Docker was not running here. P1-04 has to apply them. The CI `migrations` job is `continue-on-error`: make it blocking once it passes. Commit a real `supabase/config.toml`.
- **The decision route is not wrapped.** If the store fails, `runs/[id]/decision` still returns a 500.
- **No per-IP limit before the guard.** Every bad token becomes a call to Supabase. Add a Cloudflare rate-limit rule.
- **The guard does not check `profiles.role_chosen`.** This is listed as a gap in the threat model.
- **The demo-mode store shares one demo user,** so intake allows only 5 requests per minute across all devices. The in-memory window map is never pruned (this only affects dev).
- **CI actions are not pinned to SHAs,** and `supabase/setup-cli` uses `latest`.
- **The CSP has not been tested against the MapLibre map in a browser.**
- **Still unverified (plan §8):** Groq free-tier quotas and whether commercial use is allowed, Vercel Hobby terms, the EAS build count, Stripe in Türkiye, and the Render Frankfurt region.
- **The STT price estimate** is $0.006 per minute, a conservative guess. Groq's verified price is $0.04 per hour.

## Owner commands
```bash
cd CALL_USTA
git push -u origin feat/production-rewire   # CI runs on feat/**
# GitHub settings: allow third-party actions; enable Dependabot alerts;
# make backoffice, app and security required checks on main
# if the repo belongs to an org: add the GITLEAKS_LICENSE secret
```
Phase 1 needs Supabase (Frankfurt), Google OAuth, Cloudflare, Resend, and the bundle ID from plan §7. Cloudflare `workers.dev` is selected for initial testing; no custom domain is planned. The owner authenticates the locally installed `cf` CLI without sharing credentials in chat.
