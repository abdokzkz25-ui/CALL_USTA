# Runbook

Free-tier stack: Supabase (Frankfurt), Cloudflare Workers, Groq. Run SQL in the Supabase SQL editor or `supabase db query`.

## First Cloudflare deployment

The initial Worker config reads only `NEXT_PUBLIC_*` settings from the ignored local `.env.local`. It explicitly disables demo and AI features and does not bind the Supabase service-role key, Groq key, or push webhook secret. Keep those server-only credentials out of the Worker until their features are approved and configured.

The Worker was deployed to `https://call-usta-backoffice.callusta.workers.dev` on 2026-12-16. The live smoke test verified `/login` and `/signup` return 200, unauthenticated `/fleet` redirects to `/login`, and the disabled agents endpoint returns 503. This is a real Supabase build (`NEXT_PUBLIC_DEMO=0`), so `/signup` is active; the demo-only 404 check does not apply. Supabase Auth URL Configuration was verified on 2026-12-16: Site URL is the Worker URL; allowed redirects include `http://localhost:3000/auth/callback`, the Worker `/auth/callback`, and the Worker `/auth/callback?next=/reset-password`. The Google OAuth request uses `https://kpsvgvwamfhzhqbyflvd.supabase.co/auth/v1/callback`; verify that exact URI in the Google Cloud Web OAuth client. The `workers.dev` endpoint is public; application access relies on Supabase Auth. Migrations corresponding to local `0029`–`0034` were applied to production on 2026-12-17 before the backup restore drill; complete and document that drill before further production schema changes.

## Supabase paused (7 days idle)

Symptoms: every API call fails, login fails, health check red.
1. Dashboard, project, Restore project. Wait a few minutes.
2. Check the data is there (`select count(*) from public.jobs;`). Free tier has no backups, so if the project was deleted, restore from the latest weekly `pg_dump` (artifact or R2).
3. Prevent it: the weekly `cron.yml` keep-alive must be running. Check the last GitHub Actions run. If it failed, fix the secret and re-run.

## Groq 429 storm

Symptoms: intake returns `fallback` often, logs show `llm http 429`.
- Already automatic: `callModel.ts` falls through `LLM_CHAIN` on 429, 5xx, timeout or network error, and skips a failed entry for 60 seconds. If every entry is open it tries the first anyway. The app falls back to the manual form when all fail.
- To change models, edit the `LLM_CHAIN` env (for example `groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b,compat:<model>`) and redeploy. The breaker is per instance, so a redeploy also resets it.
- Free limit is about 200,000 tokens per day per model. Upgrade to Groq Developer (pay as you go, about $0.001 per intake) once traffic passes about 80 intakes per day. Then raise nothing in code; the per-user quota in `rpc_consume_ai_quota` still applies.
- Never add a provider that trains on user data.

## Rollback

Forward migrations only. Never edit or delete an applied migration.
1. Revert the code deploy first (Cloudflare Workers, Deployments, roll back).
2. If the schema is the problem, write a new migration (`0026_...`) that undoes or fixes it, review it, and run it through the manual-approval `migrate` job.
3. For bad data, restore the affected rows from the latest `pg_dump` into the live database. Do not restore the whole database over live data.

## pg_cron retention job missing

0025 skips scheduling with a warning if pg_cron is unavailable. Check:
```sql
select jobname, schedule, active from cron.job;
```
Expect `agent_runs_retention`, `rate_limits_cleanup`, `domain_events_cleanup`, `ai_quota_cleanup`. If one is missing, enable pg_cron (Dashboard, Database, Extensions) and re-run the `cron.schedule(...)` calls from `0025_agents_platform.sql` section 6. Check `cron.job_run_details` for failures. `agent_runs` holds personal data, so retention (30 days) matters for KVKK.

## Rotating a leaked key

1. Revoke the old key at the provider first (Groq, Resend, Cloudflare token, GitHub token).
2. For Supabase: rotate the service-role key and JWT secret in Dashboard, Settings, API. Anon key and all sessions change, so users sign in again.
3. Create the new key and update it in Cloudflare secrets and GitHub Actions secrets. Redeploy.
4. Search the git history and logs for the old value (gitleaks). If it was committed, treat it as public forever.
5. Check usage on the provider dashboard and `agent_runs` / `ai_quota` for the leak window.

## Backup job failed

`cron.yml` runs on GitHub Actions: keep-alive Mon and Thu 03:00 UTC, backup Mon 03:00 UTC. GitHub emails the repo owner when a scheduled run fails, so the email is the alarm. Check the email goes to a mailbox you read (GitHub, Settings, Notifications, Actions).
1. Open the failed run in the Actions tab and see which job and step is red.
2. `keepalive` red: curl got an HTTP error. 401 or 403 means the `SUPABASE_ANON_KEY` secret is missing or stale (Dashboard, Settings, API, anon key). Timeout or 5xx means the project is paused: do "Supabase paused" first.
3. `Require backup passphrase` red: the `BACKUP_PASSPHRASE` secret is empty. Add it (below).
4. `supabase link` or `db dump` red: usually `SUPABASE_ACCESS_TOKEN` expired or `SUPABASE_DB_PASSWORD` was reset. Update the repo secret.
5. "dump too small" red: the dump ran but is near empty. Do not trust it. Check the database has data, then re-run.
6. Re-run with Actions, Cron, Run workflow. A manual run does keep-alive and backup. Until a green backup exists, treat the data as unprotected (Free has no backups). Artifacts are kept 7 days and are encrypted (`.sql.gz.gpg`).

### Secrets the owner must add

GitHub, Settings, Secrets and variables, Actions:
- `BACKUP_PASSPHRASE` is the remaining required secret. Generate a long random passphrase (e.g. `openssl rand -base64 32`) locally and save a copy in your password manager; without it the backups cannot be decrypted. Rotating it makes older artifacts need the old value.
- `SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN`, and `SUPABASE_DB_PASSWORD` are already configured. The `SUPABASE_SERVICE_ROLE_KEY` secret is not used by `cron.yml`; delete it only if no other workflow needs it.

## Restore drill

Do this once before launch, and after any change to the backup job. Never restore into the live project.
1. Actions, Cron, latest green run, download artifact `db-backup-<run id>`. Unzip it: `roles.sql.gz.gpg`, `schema.sql.gz.gpg`, `data.sql.gz.gpg`. Decrypt each (prompts for `BACKUP_PASSPHRASE`):
```bash
for f in roles schema data; do gpg --output $f.sql.gz --decrypt $f.sql.gz.gpg; done
```
2. Create a scratch Supabase project (Free). Copy its pooler connection string, Dashboard, Connect, Session pooler.
3. Restore in this order (roles, schema, data):
```bash
export DB='postgresql://postgres.<scratch-ref>:<password>@aws-1-eu-central-1.pooler.supabase.com:5432/postgres'
gunzip -k roles.sql.gz schema.sql.gz data.sql.gz
psql "$DB" -v ON_ERROR_STOP=0 -f roles.sql    # "already exists" errors for built-in roles are fine
psql "$DB" -v ON_ERROR_STOP=1 -f schema.sql
(echo 'set session_replication_role = replica;'; cat data.sql) | psql "$DB" -v ON_ERROR_STOP=1
```
   The `set` line skips triggers and FK order checks during the load (data dumps with COPY, so order is not guaranteed).
4. Verify: `psql "$DB" -c 'select count(*) from public.jobs;'` and compare with live. Check `select jobname from cron.job;` (re-run pg_cron section if empty).
5. Delete the scratch project. Note the date and duration of the drill here: not yet done.

## Push notifications (P2-05)
Mobile registers an Expo push token into `public.push_tokens` after sign-in (physical device only). `POST /api/push` on the backoffice fans a message out to the Expo push API.
**Production status:** migrations `0029` and `0030` are already applied. The backup restore drill remains outstanding; complete it before any further production schema changes. Migration `0029` adds push tokens; migration `0030` adds phase-2 hardening.
1. Confirm the hosted database migration history lists `push_tokens` and `phase2_hardening` before enabling the push producer (both were applied on 2026-12-17).
2. Configure the Cloudflare Worker environment: `PUSH_WEBHOOK_SECRET` (long random string), plus `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Without all three the route answers 503. Never prefix the secret or service key with `NEXT_PUBLIC_`.
3. Request contract: header `x-push-secret: <PUSH_WEBHOOK_SECRET>`, JSON body `{"user_ids":[uuid,...<=100],"title":"..","body":"..","data":{"jobId":".."}}`. Tokens Expo reports as `DeviceNotRegistered` are deleted.
4. Owner action: add two Vault secrets (Dashboard, Project Settings, Vault, or SQL `select vault.create_secret('<value>', 'push_url');`): `push_url` = `https://<backoffice-host>/api/push`, `push_secret` = the same value as `PUSH_WEBHOOK_SECRET`. If either is missing (or `pg_net` is off) the triggers do nothing and never block the write; failures only log a warning.
5. Mobile: a real push needs an EAS dev/production build (Expo Go does not receive remote pushes on Android SDK 53+). Android also needs FCM credentials uploaded to EAS (`eas credentials`).
