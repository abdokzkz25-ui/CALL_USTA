# Handoff: Phase 1 (web first), 2026-12-14

**Branches:**
- `feat/production-rewire` holds the first half of Phase 1, in **PR #1** (base `Aymen-USTA`).
- `feat/phase1-finish` holds the second half, in **PR #2** (stacked on #1).
- **Abdo (advisor) merges.** Claude never merges.

**Status:**
- **The code is done.** CI passes: backoffice, app, security, and migrations with pgTAP (71/71).
- **Live database update (2026-12-17):** Supabase `kpsvgvwamfhzhqbyflvd` (Frankfurt) now also has timestamped MCP migrations corresponding to local `0029`–`0034` applied. The hosted backup restore drill remains outstanding; this migration batch was applied at the owner's explicit direction before that drill. Local files are timestamped to match the hosted migration history.
- **Still open:** the owner actions listed below.

## Done
| Card | Commits | What |
|---|---|---|
| P1-01 | 6f88b79 | `@supabase/ssr` browser and server clients. `proxy.ts` refreshes the session, using `getUser()` and never `getSession()`. |
| P1-02 | ba24273 | **Login:** Google and email, `/auth/callback`, signup, forgot and reset password. **Role picker:** `/onboarding/role` calls `set_initial_role` (once only). **Demo cookie:** ignored when Supabase is configured. Reviewed, and the P1/P2 findings fixed (server-side password check, no Host-header fallback, cookie refresh on redirect). |
| P1-03 | c99b661, ea7104b | **Fleet dashboard:** reads and writes Supabase through `lib/data/fleet.ts` (user JWT and RLS, never the service role). **`/hesap`:** account requests use migration 0027 and a rate-limited RPC open to anonymous users. **Signed-in driver:** can now create a pending fleet on their own. |
| P1-04 | b61c237, 0011 fix | `config.toml`. **Migration workflow:** triggered by `db-dryrun-*` and `db-apply-*` tags or `workflow_dispatch`. **CI migrations job:** now blocking. **Migration 0011:** fixed for SQLSTATE 55P04, a new enum value used in the same transaction. |
| P1-05 | 1438c47 (+04, 05) | **pgTAP RLS tests with 2 users, 5 files, 71 assertions.** They cover jobs, quotes and chat, the agents platform, `set_initial_role`, account requests, and fleet hardening. |
| P1-07 | 6b2284c, ffbca4d | **`cron.yml`:** a keep-alive on Monday and Thursday, and a weekly `pg_dump`. **The dump** is GPG-encrypted (AES256) and kept as a 7-day artifact. **The runbook** has the restore drill and a "backup failed" section. |
| P1-08 | ffbca4d (0028) | **Full review: no P0 findings. Fixes:** <br>• The fleet jobs policy now requires `fleet_manager`, and a trigger guards which columns can change. <br>• Approval is one atomic RPC, `rpc_fleet_decide_job`, that also accepts the quote and creates the tow. <br>• A production build without the Supabase env now fails instead of silently falling back to demo. <br>• `account_requests` keeps the first submission, records consent and deletes rows after 180 days. |
| P1-06 | — | **Deferred by the owner.** No deployment until launch; a $0 host will be picked then. Resend is also deferred. |
| Plan | e96f998 | `docs/plans/towing-dashboard-and-marketplace.md`, also in `brain/plans/`. **Towing dashboard:** Phase 1.5. **Marketplace:** Phase 4. It is a draft and has 8 open questions for the owner. |

## Decisions
- **Login:** Google is the main login. Email login uses Supabase's default SMTP, which is rate-limited, until Resend has a domain.
- **Roles on the web:** the back office is for fleet managers, support and admins. Drivers, mechanics and towing companies land on `/no-access` on the web; they use the app (Phase 2).
- **Migrations:** do not edit applied migrations. Use new timestamped migrations and the CI workflow for future schema changes. The 2026-12-17 `0029`–`0034` batch was applied directly through Supabase MCP at the owner's direction.
- **Demo builds:** `NEXT_PUBLIC_DEMO=1` is allowed only in CI or an isolated public showcase deployment with synthetic data, no Supabase credentials, and a server-only `DEMO_SESSION_SECRET`; never enable it on the production app.
- **Research:** both notes are in Obsidian `Research/`. The marketplace legal facts are **mostly unverified**.

## Open (owner)
1. **Add the GitHub secrets** `BACKUP_PASSPHRASE` and `SUPABASE_ANON_KEY`. Keep the passphrase in a password manager.
2. **Abdo merges PR #1, then PR #2.** After the merge, run **Actions → Cron → Run workflow** once.
3. **Do the restore drill** from `docs/runbook.md` once before launch, then delete the scratch project.
4. **Google sign-in:** retry it end to end. Google returned a 500 after the OAuth client was configured.
   - The redirect URI `https://kpsvgvwamfhzhqbyflvd.supabase.co/auth/v1/callback` is set.
   - Your Gmail must be in Test users.
5. **Answer the 8 questions** in the towing and marketplace plan, before Phase 1.5.
6. **Rotate the `sbp_` Supabase access token,** because it was shown in chat. Move the local `.txt` out of the repo folder (it is gitignored now).

## Open (tech, carried forward)
- **Fleet dashboard gaps:** there are no truck positions or plates a fleet manager can read, and no geocoded job location. Phase 1.5 covers this.
- **Towing:** migration `0031` adds towing membership, trucks, RLS and job assignment columns; migration `0032` adds owner-only atomic tow claim/driver-assignment RPCs and assignment-write guards. Two-company pgTAP and 20-way concurrency coverage are in CI, but local database tests remain pending Docker Desktop's Linux engine.
- **Anonymous `/hesap` form:** only a global hourly cap. Add Turnstile or an edge per-IP limit at deploy.
- **CI:** pin actions to SHAs. Node 20 actions show deprecation warnings.
- **Static Turkish copy:** the `/hesap` form still has hardcoded Turkish copy, which is not in i18n yet.

## Commands
```powershell
cd "c:/Users/msi/Downloads/TRUK SAAS project/CALL_USTA/callusta-backoffice"
npm.cmd run dev          # uses .env.local, real Supabase
npm.cmd test; npm.cmd run typecheck; npm.cmd run lint; npm.cmd run build
# migrations (from the repo root): git tag db-dryrun-N && git push origin db-dryrun-N, then db-apply-N
```

## Phase 2 needs
- **Expo account:** free.
- **Android OAuth client:** needs the package name and SHA-1.
- **iOS OAuth client:** needs the bundle ID, and an Apple account later.
- **Bundle ID decision:** for example `com.ustacagir.app`. It is permanent once the app is in a store.
