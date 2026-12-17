# Usta Çağır: what is done, what is left, how to do it

**18 December 2026.** This is the current status. Older status files in `docs/` are history.

## In short

- The phone app, the website and the database rules work together in our tests: 12 of 13 full journeys (towing companies taking a tow is the known gap below).
- Aymen's website is live at https://call-usta-backoffice.callusta.workers.dev, built from Aymen's branch, with real login.
- Aymen's branch (his PRs #22, #23 and #24) is merged into `main`: web dashboards, admin pages, fleet vehicles and the Cloudflare deploy.
- **Towing companies cannot take a tow from the phone app** since that merge. See [1](#1-towing-companies-cannot-take-a-tow-from-the-app).
- **The phone app is not ready for real users yet.** The live database is missing seven of our migrations, and no phone build has been tested.
- Do these next, in order: [2. update the live database](#2-update-the-live-database), [3. build the phone app](#3-build-the-phone-app-and-test-google-login).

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
| Whole system: real app + website + database rules (`e2e/`) | 12 of 13; tow only is a known gap |
| Database rules (pgTAP), ours and Aymen's | 318 checks |
| App and website: tests, types, lint, build | Pass in CI |

**Not tested:** a real phone, Google's own login window, push notifications, and this version against the live database.

---

## What is left, and how

### 1. Towing companies cannot take a tow from the app

Aymen's `20261216215243` makes `claim_job` refuse every tow: a tow must be claimed with `rpc_claim_tow`, which names one of the company's trucks. The phone app still claims with `claim_job` and has no truck picker, so the company's price never sends. The whole-system test marks journey 5 as a known gap. **Decide with Aymen:**

- **A, quick:** let the company owner claim without choosing a truck, with the SQL below as a new migration. The app needs no change. Four of Aymen's checks in `07_phase2_hardening.test.sql` expect the opposite and must be updated.
- **B, fuller:** add a truck picker to the app and one database function that claims, sets the truck and sends the price together.

<details>
<summary>SQL for option A: save as a new migration, <code>supabase migration new tow_claim_without_truck</code></summary>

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
```
</details>

### How the merge was done (18 December)

- Conflicts in `fleet.ts`, `package.json`, the lockfile and both READMEs. The fleet job list shows the plate saved on the job, and falls back to the driver's current fleet truck for older jobs.
- Our 0031–0034 were never applied to the live database, so they were renamed to `20261217200000`–`20261217200300`. A database built from zero now runs them after Aymen's live migrations, in the same order the live database will. Aymen's files are unchanged.
- 0032 skips the tow-claim policy Aymen already removed (`drop policy if exists`).
- The three driver policies from 0033 keep Aymen's role check, so a suspended account, or an account with another role, cannot read or change a job as its driver.
- All 318 database checks pass (ours and Aymen's), and 12 of 13 whole-system journeys (the 13th is the tow gap above).

### 2. Update the live database

**What is live** (according to Aymen's PR #5): 0001–0030, 0035, 0036 and Aymen's `202612…` migrations up to `20261217190000`. Check whether `20261217234500_vehicle_destination_and_position` is live too.
**What is missing:** `20261217200000`–`20261217200300` (were 0031–0034), `20261217210000_job_vehicle`, `20261217211000_job_ai_summary`, `20261217220000_job_media_follows_job`, and possibly `20261217234500`.


**Then apply it.** The keys are in the fork's GitHub settings, so Aymen runs this:

1. Make a backup first: GitHub > Actions > **Cron** > Run workflow. The free Supabase plan has no backups of its own.
2. GitHub > Actions > **Migrate** > Run workflow with **dry run on**. It must list only the missing migrations above.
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
