# Usta Çağır: what is done, what is left, how to do it

**17 December 2026.** This is the current status. Older status files in `docs/` are history.

## In short

- The phone app, the website and the database rules work together in our tests: 13 of 13 full journeys.
- Aymen's website is live at https://call-usta-backoffice.callusta.workers.dev, built from Aymen's branch, with real login.
- **The phone app is not ready for real users yet.** The live database is missing seven of our migrations, and no phone build has been tested.
- Do these next, in order: [1. join the two code lines](#1-join-our-main-with-aymens-branch), [2. update the live database](#2-update-the-live-database), [3. build the phone app](#3-build-the-phone-app-and-test-google-login).

---

## What is done

### Sign-up and accounts (PR #20)
- Sign up and log in by email or with Google. A new Google account keeps the role picked on the welcome screen, then answers the same questions as an email sign-up.
- Drivers must give their vehicle: type, make, model, year and plate. Older accounts without one are asked once. It can be changed under Settings > My vehicle.
- The usta and the towing company see the vehicle on the job. The plate shows only to the provider who has the job and to the driver's fleet manager.
- Fleet drivers join with the manager's invite link. Password reset and logout work.

### The job, from request to payment (PR #19)
- Request, price range, approval, final price, repair, cash or fleet bill, rating.
- Towing: tow only, or tow and then repair by the same usta.
- Fleet managers approve or decline both prices on the website.
- The database enforces the rules: a price cannot change after it is sent, work cannot start before the price is accepted, and only the driver of a finished job can review it.

### Bugs fixed on 17 December
| Problem | Now |
|---|---|
| `main` did not install or build (maplibre-gl 6) | Back to version 5 |
| The AI assistant failed for every real account | The app sends the login token |
| The usta never saw the AI's summary and safety warnings | Stored on the job and shown |
| Closing the app returned to the welcome screen and lost the open job | It reopens on the running job |
| Repair history and recent payments showed made-up jobs | They show real jobs |
| The fleet dashboard never showed plates | It does |
| The usta never saw the breakdown photo: it was readable only after taking the job, but asked for before | The photo follows the job, is larger, and opens full screen |
| The demo menu button showed for real accounts | Hidden |
| The final price was called an estimate that may change | Called the final price |

### How it is tested
| What | Result |
|---|---|
| Whole system: real app + website + database rules (`e2e/`) | 13 of 13 |
| Database rules (pgTAP) | 217 checks |
| App and website: tests, types, lint, build | Pass in CI |

**Not tested:** a real phone, Google's own login window, push notifications, and this version against the live database.

---

## What is left, and how

### 1. Join our `main` with Aymen's branch

Aymen's branch `feat/web-role-dashboards-and-deploy-readiness` (PR #5 in the fork) has the dashboards, the admin pages, the fleet vehicle list and the live deployment. Ours has the job rules, the sign-up work and the whole-system test. Neither has the other's work.

```bash
git switch -c sync/web-dashboards main
git fetch git@github.com:AYMENsl25/CALL_USTA.git feat/web-role-dashboards-and-deploy-readiness
git merge FETCH_HEAD
```

A trial merge gave conflicts in 5 files:

| File | What to keep |
|---|---|
| `callusta-backoffice/src/lib/data/fleet.ts` | Aymen's version, plus our `vehicles(plate)` in `JOB_COLS` and the line that fills `truck_plate` |
| `callusta-backoffice/package.json` | Both sides' packages, with `maplibre-gl` at 5 |
| `callusta-backoffice/package-lock.json` | Delete it and run `npm install` |
| `README.md`, `callusta-backoffice/README.md` | Aymen's layout, with our setup and test sections |

Do step 2 in the same pull request, because the migrations only run together after that fix.

### 2. Update the live database

**What is live** (according to PR #5): 0001–0030, 0035, 0036 and Aymen's seven `202612…` migrations.
**What is missing:** 0031, 0032, 0033, 0034, `20261217210000_job_vehicle`, `20261217211000_job_ai_summary` and `20261217220000_job_media_follows_job`.

We rebuilt that state in a local database and tried it:

1. **0032 fails**, because Aymen's migration already removed one of the policies it drops. In the last two lines of `0032_job_status_guard.sql`, change `drop policy` to `drop policy if exists`. This is the one exception to "never edit a migration": 0032 was never applied to a live database, and a new database ends up the same.
2. **A database built from zero also fails**, because our 0032 and 0033 sort before Aymen's files. In `20261216214710_atomic_tow_assignment.sql` and `20261217132000_fleet_intake_and_admin_user_management.sql`, the statements on `"jobs: towing_company claims open tow job"` (use `drop policy if exists`) and `"jobs: driver manages own"` (wrap the `alter policy` in a `do` block that ignores `undefined_object`) must accept a missing policy. Aymen's files are already live, so agree on this edit with Aymen first. CI needs it, the live database does not.
3. **Towing companies cannot take a job from the phone app.** Aymen's database only accepts a claim that names a truck (`rpc_claim_tow`); the app claims and sends the price in one step (`claim_job`). **Decide with Aymen:**
   - **A, quick:** let the company owner claim without choosing a truck, with the SQL below. The app needs no change. Four of Aymen's checks in `07_phase2_hardening.test.sql` expect the opposite and must be updated.
   - **B, fuller:** add a truck picker to the app and one database function that claims, sets the truck and sends the price together.
4. **Suspended drivers could still use their jobs**, because our 0033 replaces a policy where Aymen had added that check. The SQL below puts it back.

With these changes, all 217 of our checks pass, both on the rebuilt live database and on one built from zero. Of Aymen's checks, 201 pass and the four from option A fail.

<details>
<summary>SQL for points 3A and 4: save as a new migration, <code>supabase migration new sync_rules</code></summary>

```sql
-- The phone app claims a tow and sends its price in one step (claim_job 'tow').
-- 20261216215243 refused that kind. Allow it again for the owner of the company.
create or replace function public.claim_job(
  p_job_id uuid, p_kind text, p_range_min numeric default null, p_range_max numeric default null,
  p_range_comment text default null, p_line_items jsonb default '[]', p_total numeric default null
)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.current_role() is null then
    raise exception 'Must be signed in.' using errcode = '42501';
  end if;
  if p_kind = 'tow' and not public.is_tow_company_owner(auth.uid()) then
    raise exception 'Only an active towing company owner can claim a tow.' using errcode = '42501';
  end if;
  perform pg_catalog.set_config('app.tow_assignment', 'on', true);
  perform public.claim_job_unchecked(p_job_id, p_kind, p_range_min, p_range_max, p_range_comment, p_line_items, p_total);
  perform pg_catalog.set_config('app.tow_assignment', '', true);
end;
$$;

-- 0033 split the driver policy and lost the "suspended accounts" check from 20261217132000.
alter policy "jobs: driver reads own" on public.jobs
  using (driver_id = auth.uid() and public.current_role()::text = 'driver');
alter policy "jobs: driver updates own" on public.jobs
  using (driver_id = auth.uid() and public.current_role()::text = 'driver')
  with check (driver_id = auth.uid() and public.current_role()::text = 'driver');
alter policy "jobs: driver creates own" on public.jobs
  with check (
    driver_id = auth.uid() and public.current_role()::text = 'driver'
    and status::text = 'requested' and mechanic_id is null and towing_company_id is null
    and handoff_mechanic_id is null and related_job_id is null
    and price_range_min is null and price_range_max is null
  );
```
</details>

**Then apply it.** The keys are in the fork's GitHub settings, so Aymen runs this:

1. Make a backup first: GitHub > Actions > **Cron** > Run workflow. The free Supabase plan has no backups of its own.
2. GitHub > Actions > **Migrate** > Run workflow with **dry run on**. It must list only the missing migrations and the new one.
3. Run it again with dry run off.
4. Supabase dashboard > Authentication > URL Configuration > Redirect URLs: add `callusta://reset-password`.
5. Check with a test account: sign up, add a vehicle, ask for help.

The app in this repository needs these migrations. Do not give it to anyone before this step.

### 3. Build the phone app and test Google login

Google login is already switched on in Supabase, and the Web client ID is in `callusta-app/.env.example`. It does not work in Expo Go.

1. Get access to the `call-usta` organisation on expo.dev, then run `npx eas-cli login`.
2. In `callusta-app/eas.json`, add `"environment": "preview"` to the `preview` profile.
3. Save the settings on Expo, because `.env` is not uploaded. Once per value in `.env.example`:
   ```bash
   cd callusta-app
   npx eas-cli env:create --environment preview --visibility plaintext --name EXPO_PUBLIC_SUPABASE_URL --value https://kpsvgvwamfhzhqbyflvd.supabase.co
   ```
   The anon key is in Supabase under Project Settings > API. Never use the service-role key here. Set `EXPO_PUBLIC_AGENTS_URL` to the live website and `EXPO_PUBLIC_AGENTS_ENABLED` to `true`.
4. Build: `npx eas-cli build -p android --profile preview`. Open the link it gives on the phone to install.
5. Find the key's SHA-1 with `npx eas-cli credentials -p android`. In Google Cloud > APIs & Services > Credentials, the Android client for `com.callusta.app` must have this SHA-1.
6. On the phone, test Google sign-up, the vehicle form, a full job with a second phone, closing the app mid-job, a photo and a notification.

If Google login fails, the phone log shows `google sign-in failed:` and a code. `DEVELOPER_ERROR` or `10` means the SHA-1 in point 5 is wrong. On iPhone, also switch on "Skip nonce checks" for Google in Supabase.

### 4. Licence and certificate photos: decide first

The sign-up form says "uploaded", but **the photo is not sent anywhere**, and nobody checks it. Identity documents fall under KVKK, so decide whether we need them at launch.

- **If not yet:** remove `DocUpload` from `callusta-app/src/components/SignupDetails.tsx` and the "we will verify" texts (`auth.verifyNote…`).
- **If yes:** a private storage bucket that only the owner and staff can read, an admin page to approve, a rule in `claim_job` that refuses ustas who are not approved, and a date when the photo is deleted.

### 5. Missing features

| What | How |
|---|---|
| **Ustas get no alert for a new job.** They must keep the app open | Notifications already exist for status changes (0030, `/api/push`). Add one for new jobs, to ustas who are available and near |
| **No fleet invoice is created** | When a fleet job is completed, add its price to `fleet_invoices`. The manager's page already lists them |
| **A fleet truck is typed in twice** | Aymen's `fleet_vehicles` has the manager's list. Let `set_job_vehicle` use the driver's assigned truck first, and skip the vehicle form for those drivers |
| **The fleet map is empty for real fleets** | Needs the driver's location during a job and a privacy rule for it |
| **Company and legal details are placeholders** | Real company name, address, terms and KVKK text |
| **Online payment** | Not planned for launch (`docs/adr/004-cash-at-launch.md`) |

### 6. Small bugs found by reading the code, not fixed

- Settings > Push notifications: the switch does nothing.
- The app forgets the chosen language when it is closed and starts in Turkish.
- Two fallback names, "Your mechanic" and "Your tow provider", are always in English.

### 7. Dependencies

Dependabot PRs #12 (TypeScript 7 for the website) and #16 (16 app packages) are open. Merge one at a time, and only when CI is green. Do not accept `maplibre-gl` 6 without changing `TruckMap3D.tsx`.

---

## How to check your work

```bash
cd callusta-app        && npm ci && npm run typecheck && npm test
cd callusta-backoffice && npm ci && npm run lint && npm run typecheck && npm test
cd e2e                 && npm ci && npx playwright install chromium && npm test   # about 3 minutes
```

If a journey fails, screenshots of what each person saw are in `e2e/.build/failures`. The database tests need Docker (`supabase test db`) or run in CI.
