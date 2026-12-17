# Call Usta — Full Technical Blueprint

**Prepared:** 2026-09-03 (pricing/dispute policy, real backend wiring, and priority-list items 1-7 all added 2026-09-05 — see §20, which is fully current as of end of day). **Purpose:** one document covering the whole system end to end — every feature, workflow, user story, screen, integration, notification, and API requirement, plus backend/security/cloud/database/scalability posture — with an honest status on each item. This supersedes nothing; `docs/architecture/SAD.md` stays the architecture-decision record (ADRs, why), `docs/callusta-workflow-blueprint.md` stays the job-lifecycle node graph, `docs/technical-status-and-next-steps.md` stays the running build-order log, `docs/callusta-pricing-cancellation-dispute-policy.md` is the detailed pricing/cancellation/dispute/anti-fraud policy referenced throughout §5/§7/§11/§20 below (ADR-10). This doc is the cross-cutting reference that ties all of those together into one picture.

**Status legend used throughout:** ✅ Live (built, running against the real Supabase project) · 🚧 Partial (some of it real, some still fixture/mock) · ⬜ Planned (designed/scoped, not built).

**Sep 7 update:** fleet approval and towing were substantially redesigned and built this session (ADR-11, `docs/architecture/SAD.md`) — a real DB-enforced fleet-manager gate at all three approval points (no dollar threshold), Towing Company as a first-class role, tow-to-repair auto-continuation, and a silent-timeout escalation flow. `docs/callusta-complete-job-workflow.md` is now the authoritative, current reference for all of that — this document's §2/§3/§7/§11/§20 below are updated to match at a summary level, but the workflow doc is the one to read for full detail, edge cases, and rationale.

**Sep 18 update:** two things below are now stale wherever they say fleet_manager provisioning is "manual/SQL-only, not self-service" — a real self-serve door was built and DB-layer smoke-tested this session (migration `0023_fleet_self_serve_signup.sql`): a fleet manager signs up and creates their company directly (`callusta-backoffice` `/signup` → `/create-fleet`), and drivers join via a generated invite link, both without any admin step. The fleet still needs manual approval before its drivers can request jobs (`fleets.status`), and promoting `support_agent`/`admin` is still correctly manual/internal-only — see `docs/current-account-provisioning-flow.md` for the accurate current diagram. Separately, **the `/support` portal (ticket queue + user/job lookup) was pulled out of `callusta-backoffice` entirely** — it's being rebuilt as its own app/line later (archived, not deleted, at `docs/archive/callusta-backoffice-support-portal`); `callusta-backoffice` is fleet-manager-only now. This means §16/§17/§20's framing of `/support` as a `callusta-backoffice` feature, and the "single highest-leverage next back-office feature" line further down, are both superseded — that work now waits on the standalone app, not this repo. A real, pre-existing bug was also found and fixed along the way: a circular RLS dependency between `jobs` and `mechanic_profiles` meant *any* authenticated user's `SELECT` on `jobs` failed outright (migration `0024_fix_jobs_mechanic_profiles_recursion.sql`) — unrelated to the fleet work, but real and live until fixed today.

---

## 1. High-Level Architecture

```mermaid
graph TB
    subgraph Clients
        DA["Driver/Mechanic App<br/>React Native + Expo<br/>callusta-app/"]
        BO["Fleet + Support Back Office<br/>Next.js 16<br/>callusta-backoffice/"]
    end

    subgraph Supabase["Supabase — one shared project (ADR-8/ADR-9)"]
        AUTH["Auth (GoTrue)<br/>email/password, session, password reset"]
        PG["Postgres<br/>13 tables, RLS on every one"]
        REST["Auto-generated REST (PostgREST)<br/>the API layer — no hand-built API service"]
        EDGE["Edge Functions (Deno)<br/>privileged ops only — ⬜ none built yet"]
        STORAGE["Storage<br/>⬜ planned — license/cert photos, job photos/videos"]
    end

    subgraph External["Managed third-party — not operated by us"]
        STRIPE["Stripe Connect<br/>⬜ payments, payouts, mechanic KYC"]
        MAPS["react-native-maps<br/>✅ live in-app, real key ⬜ needed post-EAS"]
        PUSH["Expo Push<br/>⬜ real push — today: in-app toast only"]
        COMCHECK["Comdata ComCheck / EFS<br/>⬜ real verification — today: mocked"]
        TWILIO["Twilio (V2 — masked calling)<br/>⬜ deferred by design, SAD §5"]
    end

    DA <-->|supabase-js| REST
    DA <-->|supabase-js| AUTH
    BO <-->|@supabase/ssr| REST
    BO <-->|@supabase/ssr| AUTH
    REST --> PG
    EDGE --> PG
    EDGE -.-> STRIPE
    EDGE -.-> COMCHECK
    EDGE -.-> PUSH
    DA -.-> MAPS
```

**Pattern (unchanged from SAD ADR-1):** modular monolith, not microservices — one Supabase project instead of a hand-rolled API service. Supabase's auto-generated REST API (PostgREST) *is* the API layer for anything RLS can gate directly (reads, and writes a real user is allowed to make); Edge Functions are reserved for the handful of operations that need a privileged key (Stripe secret key, push notification server key) or cross-cutting logic (dispatch broadcast, fee calculation) — see §8.

**Two client apps, one backend, three real user-facing surfaces:**
1. **Driver** and **Mechanic** — `callusta-app` (Expo, iOS/Android/Web, 6 languages).
2. **Fleet Manager** and **Support/Admin** — `callusta-backoffice` (Next.js, English only, web).

---

## 2. Roles & Personas

| Role | Surface | Auth status | Purpose |
|---|---|---|---|
| **Driver** | `callusta-app` | ✅ real signup/login | Requests repairs/tows, tracks, pays, rates. |
| **Mechanic** | `callusta-app` | ✅ real signup/login | Receives jobs, quotes, repairs, gets paid; can opt into towing (`offers_towing`, ADR-11). |
| **Towing Company** (ADR-11, new) | `callusta-app` | ✅ real signup/login | Receives tow-only/tow-and-repair-fallback jobs, quotes a firm tow price, gets paid. |
| **Fleet Manager** | `callusta-backoffice` `/fleet` | ✅ real login, role-gated | Approves **every** fleet-sponsored request at all three real gates (range/firm-price/tow-price) — no dollar threshold (ADR-11); sees spend, roster, invoices. Dashboard is ✅ built. |
| **Support/Ops Agent** | `callusta-backoffice` `/support` | ✅ real login, role-gated | Reviews verification docs (⬜ not built), handles tickets (✅ dashboard built, no data source yet). |
| **Admin** | `callusta-backoffice`, both `/fleet` and `/support` | ✅ real login | Superset of both back-office roles; only grantable via manual SQL today (by design — no self-elevation). |

Role storage: `public.profiles.role` (enum `driver | mechanic | fleet_manager | support_agent | admin`). Driver/mechanic are self-selectable at signup; the other three are never settable by a client, only by an admin/service-role action (`0003_auth_hardening.sql`).

---

## 3. Complete Feature Inventory

### 3.1 Driver features

| Feature | Status | Notes |
|---|---|---|
| Account signup/login | ✅ Live | Real Supabase Auth, email confirmation required. |
| Password reset (email link) | ✅ Live | Deep-link flow, `ForgotPasswordScreen`/`ResetPasswordScreen`. |
| Change password (logged in) | ✅ Live | Settings → Change password. |
| Driver's license upload | 🚧 Partial | Photo picker works; not uploaded to Storage, no verification review triggered. **Deliberately deferred to the end of the build (Sep 5 decision, §20)** — real verification needs a government/authority API to confirm a license is genuine, not a human-eyeballs-a-photo queue; building the latter now risked getting thrown away. |
| Employment type + fleet declaration | ✅ Live (schema) | `profiles.employment_type`/`declared_fleet_name`/`declared_fleet_mc_dot` written on signup. Not yet linked to a real `fleets` row (needs admin action, by design). |
| One-tap emergency request, GPS | ✅ Live | Real `jobs` insert via `SupabaseJobsRepository` (`src/data/jobsRepository.ts`). GPS itself is still a fixture coordinate near Forsyth, GA — real device GPS wiring is a separate, small remaining item. |
| Structured issue picker (category → subcategory) | ✅ Live (UI) | Real researched taxonomy, `src/data/issues.ts`; `jobs.category` enum matches it. |
| Photo/video attach | ✅ Live | Uploaded to a private `job-media` Storage bucket at request time, real `jobs.photos`/`videos` paths (migration 0006). Mechanic sees a real thumbnail/"video attached" indicator on `MechanicJob` via a signed URL. |
| "Truck blocking traffic" safety flag | ✅ Live (UI) | `jobs.blocking_traffic` column exists. |
| Live map, nearby mechanics + ETA | ✅ Live | Real broadcast pool + first-accept claim (SAD ADR-5). Real mechanic position (`mechanic_profiles.lat`/`lng`, migration 0008, pinged via `expo-location` every ~20s while available) drives a real haversine ETA and a real moving pin on Matching/Tracking — degrades to no pin (not a fake one) if location permission is denied. Still no `dispatch-broadcast` Edge Function/push — matching is a client-side radius filter on the open pool, not a server-side broadcast (§8/§20). |
| Quote review — accept/decline | ✅ Live | Real `quotes` insert/accept/decline. The Sep 1 renegotiate/counter-offer loop is retired by product policy (ADR-10) — the on-site price is firm, no negotiation UI or backend path anymore. |
| Fleet approval-threshold routing | 🚧 Partial | UI branch built (`FleetApprovalScreen`), now reads the real quote total; still a local timer stub — real routing needs the `/fleet` queue UI, which doesn't exist yet. |
| In-app chat | ✅ Live | Real `chat_messages` insert/select, polling-based (no Realtime subscription — `supabase_realtime` publication not confirmed enabled on these tables, polling needed zero new infra). |
| Payment — card / ComCheck-EFS / fleet net-terms | 🚧 Partial, charge fully mocked | UI reads the real quote total. No real `payments` row is written at all — that table has **no client insert policy by design** (ADR-7/§11): real charge/payout creation is meant to run through a service-role Edge Function, which doesn't exist yet. **Stripe Connect is deliberately deferred to the end of the build alongside verification (Sep 5 decision, §20).** |
| Digital invoice + PDF receipt | ✅ Live (generation) | Real PDF via `expo-print`/`expo-sharing`; content now sourced from the real accepted quote, not fixtures — payment itself stays mocked per the row above. |
| Ratings & reviews | ✅ Live | Real `reviews` insert on Invoice's submit-rating step. Still nothing computes `mechanic_profiles.rating_avg`/`rating_count` from these (needs a trigger or Edge Function, §8) — ratings are captured, just not yet aggregated. |
| Repair history | 🚧 Partial | Screen built; reads fixtures, not real `jobs` history. Untouched this pass. |
| Push notifications | 🚧 Partial | In-app toast simulation only (`ToastHost`) — no real Expo Push registration yet. |
| Multi-language UI (6 languages) | ✅ Live | Full, including the newest auth/reset-password strings. |
| Cancellation (any stage) | ✅ Live (UI) | One real `CancelSheet` flow, all stages. |
| Settings (language, notifications toggle, log out, change password) | ✅ Live | Log out and change-password are real; notification toggle is a UI stub (nothing to toggle yet). |

### 3.2 Mechanic features

| Feature | Status | Notes |
|---|---|---|
| Account signup/login | ✅ Live | Real Supabase Auth. |
| ASE/trade cert upload, years experience, services, service radius, mobile-capable | 🚧 Partial | Form + real device photo picker; `mechanic_profiles` row is created for real on signup (services/radius/mobile_capable persisted); the cert photo itself isn't uploaded to Storage — same end-of-build deferral as the driver's license above. |
| Availability toggle | ✅ Live | Wired to `mechanic_profiles.availability`; the open-pool poll on the dashboard only runs while toggled on. |
| Job request pool (broadcast) | ✅ Live | Real RLS-gated open-pool query, polled every few seconds on `MechanicDashboard` while available — now filtered to the mechanic's real `service_radius_mi` from their real pinged position (client-side haversine, not PostGIS, per ADR-5's "not an optimization engine" stance), with a distance shown on each request. |
| Accept/decline job | ✅ Live | Real claim (`jobs.mechanic_id`/`status` update) — returns a clean "already taken" message if another mechanic claimed it first (the RLS policy's WHERE clause makes that race safe). |
| On-site assessment → mobile-vs-shop decision | ✅ Live | `jobs.repair_location`/`status` written for real. |
| Tow arrangement sub-flow | ✅ Live | `jobs.tow_partner`/`tow_fee` written for real. |
| Quote builder (itemized) | 🚧 Partial | Real `quotes` insert; still one lump price field in the UI (not broken into separate travel/parts/labor line items yet) — a known simplification, not itemized per ADR-10's fuller model. |
| Live tracking (own map + status stepper) | 🚧 Partial | Real `jobs.status` writes (`repairing`/`completed`); no real map/location, same reasoning as the driver-side map above. |
| Payout after platform fee | ⬜ Planned | No Stripe Connect integration yet — nothing to actually pay out. Deferred to the end of the build (§20). |
| Earnings history | 🚧 Partial | UI reads fixtures. Untouched this pass. |
| Ratings received | ✅ Live | A real `after insert on reviews` trigger (migration 0010) recomputes `rating_avg`/`rating_count`. Needed a small fix to the existing self-write-block trigger (0003) alongside it — it would have blocked this trigger's own legitimate update too, since `auth.uid()` reflects the original client's JWT throughout the transaction regardless of which function runs; fixed via `pg_trigger_depth()` to distinguish a direct client write (still blocked) from a nested trigger-driven one (now allowed). |

### 3.3 Fleet Manager features

| Feature | Status | Notes |
|---|---|---|
| Login, role-gated to `/fleet` | ✅ Live | |
| Spend summary | ✅ Live | Computed directly from real `quotes.total` for the fleet's accepted+ jobs — not from `fleet_invoices`, since nothing writes those yet (needs the ADR-7 service-role Edge Function). Labeled honestly as a quote-derived total, not an invoiced one. |
| Pending-approval queue (jobs over `fleets.approval_threshold`) | ✅ Live | Real Approve/Decline (migration 0009 added the fleet_manager UPDATE policy `jobs` never had). `requestHelp()` also had a real bug fixed alongside this — `jobs.fleet_id` was never actually being set from the driver's profile, which would have silently broken this whole feature for a genuinely fleet-linked driver. |
| Driver roster | ✅ Live | Real `fleet_drivers` read — legitimately empty until an admin links a driver (SAD §17, by design, no self-link). |
| Invoice history | ✅ Live | Real `fleet_invoices` read — legitimately empty for the same reason as spend summary above. |

### 3.4 Support/Admin features

| Feature | Status | Notes |
|---|---|---|
| Login, role-gated to `/support` | ✅ Live | |
| Open ticket queue | 🚧 Real, but no data source yet | Real UI (assign to self, mark resolved), but nothing in `callusta-app` creates a `support_tickets` row — there's no in-app "contact support" flow. A real, working queue with nothing feeding it. |
| Verification-document review queue | ⬜ Planned | `verification_reviews` table + RLS exist, no UI, and nothing currently *writes* a pending row on signup either — a real gap, not just a missing screen. |
| User/job lookup | ✅ Live | Real search — a UUID searches `jobs`/`profiles` by id, anything else searches `profiles` by email/name. |
| Manually granting fleet_manager/support_agent/admin roles | ✅ Live (via SQL) | By design, not self-service yet — `update profiles set role = ...` run directly. A real admin UI for this is ⬜ planned. |

---

## 4. Every Screen

### `callusta-app` (23 screens)

| Screen | Role | Status |
|---|---|---|
| Welcome | both | ✅ Live |
| Auth (login/signup) | both | ✅ Live — real auth |
| ForgotPassword | both | ✅ Live — real |
| ResetPassword | both | ✅ Live — real |
| Home | driver | ✅ real job creation |
| Matching | driver | ✅ real (polls for a real claim; no fixture mechanic list anymore) |
| Quote | driver | ✅ real (firm price, no negotiate) |
| FleetApproval | driver | 🚧 real quote total, approval itself still a stub |
| Tracking | driver | ✅ real (polls job status; no real map location) |
| Chat | driver | ✅ real messages |
| Payment | driver | 🚧 real quote total, charge itself mocked (no `payments` row — RLS blocks it by design) |
| Invoice | driver | ✅ real quote/rating (real PDF generation unchanged) |
| RepairHistory | driver | 🚧 fixture-backed (untouched) |
| MechanicDashboard | mechanic | ✅ real (availability, open pool) |
| MechanicJob | mechanic | ✅ real (claim, assessment, quote submit) |
| MechanicTracking | mechanic | ✅ real (status writes; no real map location) |
| Settings | both | ✅ Live (log out, change password real; language real; notification toggle stub) |
| EdgeNoMechanic | driver | 🚧 demo-menu only |
| EdgeDeclined | driver | 🚧 demo-menu only |
| EdgeFleetDeclined | driver | 🚧 demo-menu only |

### `callusta-backoffice` (8 routes)

| Route | Role | Status |
|---|---|---|
| `/login` | any | ✅ Live |
| `/forgot-password` | any | ✅ Live |
| `/reset-password` | any | ✅ Live |
| `/` (redirect router) | any | ✅ Live |
| `/no-access` | driver/mechanic | ✅ Live |
| `/fleet` | fleet_manager, admin | 🚧 placeholder |
| `/support` | support_agent, admin | 🚧 placeholder |

---

## 5. Every Workflow

1. **Onboarding** — role select → signup (with role-specific fields) → email confirmation → profile completion → dashboard. ✅ real, end to end, as of this session.
2. **Password reset** — forgot password (email) or change password (logged in) → new password set. ✅ real, both apps.
3. **Job request → dispatch → assessment → quote → approval → repair → payment → rating** — the full node graph in `docs/callusta-workflow-blueprint.md`. ✅ Real end to end through `SupabaseJobsRepository`/`SupabaseMechanicRepository` (`callusta-app/src/data/jobsRepository.ts`) as of Sep 5, except: fleet-approval routing (still a stub, item 5) and payment settlement (still mocked, item 7) — both by design, see those items.
4. **Renegotiate loop** — ✅ Removed, not just superseded. ADR-10's firm-price policy is now the actual built behavior: `QuoteScreen` has no negotiate UI, `jobsRepository` has no `negotiateQuote` method. The `quotes.status = 'negotiating'`/`counter_offer` column stay in the schema (harmless, unused) per the ADR's own reasoning against a needless breaking migration.
5. **Fleet approval routing** (over-threshold quote → fleet manager decision) — 🚧 `FleetApprovalScreen` reads the real quote total; approval itself is still a local timer stub (auto-approves) — there's no `/fleet` queue for a human to actually decide against yet.
6. **Cancellation** (any stage, with reason) — ✅ Real `jobs.status='cancelled'`/`cancel_reason` writes at every real cancel point (Matching, Quote decline, Tracking). ⬜ Still planned: status-gated billing amounts and `cancelled_by`/`cancel_reason_code` per ADR-10 — today's flow records *that* a job was cancelled and why (free text), not what's owed or who's at fault.
7. **Payment settlement fork** (card / ComCheck-EFS / fleet net-terms) — 🚧 UI reads the real quote; no `payments` row is written at all (no client insert policy, by design) and no real charge/verification/invoice creation. **Deferred to the end of the build alongside verification — see §20's Sep 5 sequencing note.**
8. **Verification review** (driver license / mechanic cert) — ⬜ Planned, and explicitly **deferred to the end of the build** (Sep 5 decision, §20) — a manual human-review queue was drafted and then deliberately not shipped, because real verification needs a government/authority API to confirm a license or certification is genuine; building a stand-in now risked getting thrown away, and gating mechanic dispatch on an unreachable "approved" status would have blocked all testing.
9. **Admin role-granting** — ✅ real but manual-SQL-only by design (no self-elevation).
10. **Two-gate pricing → cancellation billing → post-completion dispute** (ADR-10) — ⬜ Planned, none of it built: mechanic discloses a price range + reasoning at job-accept (driver/fleet-manager must accept before travel) → firm itemized on-site price after assessment (accept-or-decline, no negotiation) → cancellation billing read off which gate was last accepted, never charged to the driver when the mechanic is at fault → post-`completed` disputes get a payout-holdback window before mechanic payout, mediated through `support_tickets`. Mechanic-side accountability for bad-faith cancellation runs on dispatch standing/reliability score, not cash (nothing to claw back — payout only happens after completion + the hold window). Anti-abuse signals (structured cancel reasons, GPS-at-arrival, range-vs-final-price mismatch, chat keyword scan, per-user rate thresholds) surface only a flagged tail to support — everything else stays frictionless. Personal-safety/conduct incidents are explicitly not adjudicated by Call Usta. Full detail: `docs/callusta-pricing-cancellation-dispute-policy.md`.

---

## 6. User Stories

### Driver
- As a driver, I can sign up with my email/password and declare whether I'm an owner-operator or a company driver, so the app knows who pays.
- As a driver, I can request a repair with one tap, my GPS location filled in automatically, so I don't have to type an address mid-breakdown.
- As a driver, I can describe my problem with real repair terminology (or say "not sure"), so the mechanic knows what to expect before arriving.
- As a driver, I can see nearby mechanics and their ETA on a live map, so I know help is coming and when.
- As a driver, I can review an itemized quote and accept, decline, or negotiate it before any work starts, so I'm never surprised by the price.
- As a company driver, my fleet's back office can approve or decline quotes above our threshold, so I never commit company money I'm not authorized to.
- As a driver, I can chat with my mechanic in-app, so I can coordinate without sharing my phone number.
- As a driver, I can pay by card, a ComCheck/EFS code, or have it billed straight to my fleet, so however my company or I actually pay for repairs is supported.
- As a driver, I get a digital, shareable PDF receipt, so I have a record for my own accounting or my fleet's.
- As a driver, I can rate my mechanic, so future drivers get a trustworthy pool to choose from.
- As a driver, I can cancel a request at any stage with a reason, so I'm not stuck if my situation changes.
- As a driver, I can reset my password by email if I forget it, and change it from Settings if I'm logged in.
- As a driver, I can use the app in my own language (English, Spanish, Punjabi, Arabic, Russian, or Ukrainian).

### Mechanic
- As a mechanic, I can sign up with my certification, years of experience, services offered, and service radius, so I get matched to relevant, reachable jobs.
- As a mechanic, I can toggle my availability, so I only get dispatched jobs when I'm actually working.
- As a mechanic, I can see and accept open job requests near me, so I get paid work without cold-calling for it.
- As a mechanic, after arriving I can decide whether a repair is mobile-doable or needs a shop, so unsafe or equipment-dependent jobs get towed instead of botched roadside.
- As a mechanic, I can build an itemized quote (and a tow line if needed), so the driver sees exactly what they're paying for.
- As a mechanic, I get paid promptly regardless of which payment rail the driver used — including fleet net-terms, where the platform fronts my payout instead of me waiting on the carrier's invoice to clear.
- As a mechanic, I can track my earnings and payout history, so I know my business is being run fairly.

### Fleet Manager
- As a fleet manager, I can log in and see only my own fleet's drivers, jobs, and invoices — never another fleet's.
- As a fleet manager, I can approve or decline a quote before it becomes a chargeable repair, so I control spend without micromanaging every driver.
- As a fleet manager, I can see my fleet's invoice history and outstanding balance, so I can reconcile against our own books. *(⬜ not built yet — the data model and RLS support it, no UI does.)*

### Support/Admin
- As a support agent, I can review a driver's or mechanic's uploaded verification documents before they can request/take jobs, so unverified people can't use the platform. *(⬜ not built yet.)*
- As a support agent, I can see and resolve support tickets tied to a job or a user, so operational issues get handled. *(⬜ not built yet.)*
- As an admin, I can grant fleet_manager/support_agent status to a real employee's account, so the back office has real staff on it — currently done by hand via SQL, deliberately not self-service.

---

## 7. Data Model / Database (Postgres via Supabase, RLS on every table)

| Table | Purpose | RLS summary |
|---|---|---|
| `profiles` | 1 row per `auth.users`, role + identity | Owner reads/updates own; support/admin read/write all; fleet manager reads own fleet's drivers; self-elevation of `role`/`fleet_id` blocked by trigger (tested live). |
| `mechanic_profiles` | Services, radius, cert, availability, rating, **`offers_towing` (ADR-11)** | Owner manages own (rating fields blocked from self-write, tested live); matched driver reads; support/admin full access. |
| `towing_company_profiles` (ADR-11, new) | Service area, vehicle types, fleet size, pricing basis, availability, rating | Owner manages own; matched driver reads; support/admin full access. |
| `vehicles` | Driver's truck info | Owner manages own; support/admin full access. |
| `jobs` | The core entity — request through completion | Driver manages own; mechanic reads open pool **as a verified mechanic only** (bug found + fixed Sep 3) + assigned jobs, narrowed further by ADR-11 (`offers_towing`-gated for `tow_and_repair`); towing company reads its own open tow pool + assigned jobs (ADR-11); fleet manager approves own fleet's jobs at all three gates, **DB-enforced by a trigger** (ADR-11 — a client-side-only version was confirmed live-bypassable and fixed); support/admin full access. |
| `quotes` | Price, line items, negotiate state | Job participants (driver+mechanic+**towing company**, ADR-11) read/write; support/admin full access. |
| `payments` | Method, status, Stripe/ComCheck/fleet references | Job participants read-only; writes are support/admin (i.e. meant to run through a service-role Edge Function) only — a client can never self-report "paid." |
| `reviews` | Rating + comment | Job participants read; author inserts as self only; support/admin full access. |
| `chat_messages` | In-app chat | Job participants read/write as self; support/admin full access. |
| `fleets` | Real fleet/carrier entity, admin-provisioned | Fleet manager reads own; support/admin read all; **no insert policy for anyone but service role**, by design. |
| `fleet_drivers` | Fleet ↔ driver membership | Fleet manager/support/admin read. |
| `fleet_invoices` | Net-terms billing | Fleet manager reads own (read-only); support/admin full access. |
| `support_tickets` | Ops tickets | Support/admin full access only. |
| `verification_reviews` | Document review queue | Owner reads own; support/admin full access. |

Full column-level detail lives in the migration files themselves (`callusta-backoffice/supabase/migrations/0001`–`0018`) — those are the actual schema source of truth, this table is the summary.

**ADR-10 additions — ✅ live as of migration 0007 (Sep 5):** two new `job_status` values (`range_proposed`, `range_accepted`, inserted ahead of `mechanic_en_route`); `jobs.price_range_min`/`max`, `range_comment`, `range_accepted_at`, `cancelled_by` (driver/mechanic/system, written on every real cancel path now). **Still ⬜ not migrated:** `cancel_reason_code`'s fuller vocabulary, `arrived_at`+lat/lng GPS corroboration, `warranty_expires_at` (post-completion dispute linkage — the column now exists per ADR-11 below, but nothing sets it for warranty purposes yet), `payments.payout_hold_until`/`payout_released_at` (waits on Stripe, deferred to the end per §20), `mechanic_profiles.reliability_score`, `chat_messages.flagged`/`flag_reason`, `support_tickets.ticket_category`/`resolution`/`refund_amount`. Full column-level spec: `docs/callusta-pricing-cancellation-dispute-policy.md` §10.

**ADR-11 additions — ✅ live as of migrations 0011–0018 (Sep 7):** `jobs.mobility`/`request_type`/`towing_company_id`/`released_to_towing_companies`/`related_job_id` (now actually used, for the tow→repair auto-continuation link — see below); two new `job_status` values `range_pending_fleet_approval` and `tow_pending_fleet_approval` (the latter deliberately distinct from `fleet_approval_pending`, not a reuse — a draft that shared the status would have mispriced cancellation billing, caught before shipping); per-gate `range_approved_by`/`quote_approved_by`/`tow_approved_by` + decided-at timestamps and a shared `fleet_decision_reason`; `fleet_pending_since`/`fleet_escalated_at` for the no-response escalation flow; `cancelled_by` gains `fleet_manager`/`towing_company`. A Postgres trigger (`prevent_fleet_gate_bypass`) blocks any non-fleet-manager from advancing a job out of a pending-fleet status. A security-definer function (`create_followup_repair_job`) auto-creates the linked repair job once a `tow_and_repair` job's tow leg completes. Full detail: `docs/callusta-complete-job-workflow.md` §13/§19/§20.

---

## 8. Every API Requirement

Call Usta deliberately has **no hand-built REST/GraphQL API service** (SAD ADR-1/§6, reaffirmed in `docs/technical-status-and-next-steps.md` §6) — Supabase's auto-generated PostgREST API, gated by RLS, is the API layer for anything a real user is allowed to do directly. What's actually needed beyond that:

### Covered by PostgREST + RLS already (✅ schema/policies live, client wiring ⬜ pending)
- All CRUD a driver/mechanic/fleet manager/support agent does *on their own or visible data* — creating a job, reading matched jobs, posting a quote, chatting, reading invoices, etc. No custom endpoint needed for any of this.

### Needs a Supabase Edge Function (⬜ none built yet — privileged operations only)
| Function | Why it can't just be a client insert |
|---|---|
| `dispatch-broadcast` | Radius + category matching logic (SAD ADR-5) is cross-cutting — needs to query many mechanics regardless of RLS visibility scoping, which a client shouldn't be able to do. |
| `stripe-create-payment-intent` | Needs the Stripe **secret** key — never exposed client-side. |
| `stripe-webhook` | Receives Stripe's server-to-server events (payment succeeded/failed) — updates `payments.status`; can't be a client call by definition. |
| `stripe-connect-onboarding` | Creates a mechanic's Connect account + onboarding link — secret key again. |
| `stripe-payout` | Triggers the mechanic transfer on job completion — secret key again, and owns the fleet-net-terms float logic (ADR-7). |
| `comcheck-verify` | Would call a real Comdata/EFS partner API in production (mocked client-side for the V1 demo, per ADR-6 — that mock is fine to keep until this Edge Function is built). |
| `fleet-invoice-create` | Writes to `fleet_invoices`, which has no client insert policy anywhere, by design. |
| `send-push` | Needs the Expo Push server access token — triggers real push on job status changes, replacing the current in-app toast simulation. |
| `compute-mechanic-rating` | Recomputes `mechanic_profiles.rating_avg`/`rating_count` from `reviews` on insert — those columns are explicitly blocked from client self-write (tested live this session), so *something* privileged has to set them. |

None of these are built yet. This list is the actual backlog for "backend work" beyond schema/RLS.

---

## 9. Every Integration

| Integration | Status | Purpose |
|---|---|---|
| Supabase Auth | ✅ Live | Email/password, session, password reset email delivery. |
| Supabase Postgres + RLS | ✅ Live | The database and its access control. |
| Supabase Storage | ⬜ Planned | License/cert photos, job photos/videos — buckets not created yet. |
| `react-native-maps` | ✅ Live | Real interactive maps in Matching/Tracking/MechanicTracking; uses Expo Go's bundled testing key on Android, Apple Maps free on iOS — a real Google Maps Platform key is only needed once this becomes a standalone/EAS build. |
| Stripe Connect | ⬜ Planned | Card payments, mechanic KYC/payout, 1099 generation (ADR-3). |
| Comdata ComCheck / EFS | ⬜ Planned (mocked in-app for now) | On-road payment code verification (ADR-6). |
| Expo Push Notifications | ⬜ Planned | Real push — today's toast banners are a UI simulation of this, not the real thing. |
| Twilio | ⬜ Deferred to V2 by design (SAD §5) | Masked voice calling — chat covers V1's communication need. |

---

## 10. Every Notification

| Trigger event | Channel today | Channel planned |
|---|---|---|
| Mechanics found nearby | In-app toast (simulated) | + Expo Push |
| Quote ready | In-app toast (simulated) | + Expo Push |
| Mechanic arrived | In-app toast (simulated) | + Expo Push |
| Payment complete | In-app toast (simulated) | + Expo Push |
| Fleet approved/declined | In-app toast (simulated) | + Expo Push, + email to fleet contact |
| Password reset requested | ✅ Real email (Supabase Auth) | — already real |
| New verification document submitted | None yet | Push/email to support agents once the review queue exists |
| New support ticket | None yet | Push/email to support agents once tickets exist |
| Fleet invoice issued | None yet | Email to `fleets.billing_contact_email` |

---

## 11. Security

**Auth model:** Supabase Auth (GoTrue), email/password, session persisted via httpOnly cookies (web) / AsyncStorage (mobile). `getUser()` used for server-side checks (revalidates against Supabase, doesn't trust the cookie) everywhere it matters. Two-layer gate in the back office: coarse (`proxy.ts` — logged in or not) + fine (`requireRole()` per route tree — right role or not).

**Authorization model:** Postgres Row-Level Security on every table (14 as of ADR-11's `towing_company_profiles`) — the database itself enforces access, not application code alone. `current_role()`/`current_fleet_id()` security-definer helpers avoid the self-referencing-policy recursion trap.

**Hardening done and verified live Sep 3–5** (not just written — actually tested against the live DB with simulated per-role sessions):
- Role self-elevation blocked (a user cannot set their own `role` or `fleet_id`).
- Mechanic rating fields blocked from self-write.
- **A real bug found and fixed**: the mechanic job-broadcast-pool policy didn't check the requester was actually a mechanic — any driver could see, and self-claim, another driver's open job. Fixed and regression-tested.
- Signup role is allowlisted server-side (only `driver`/`mechanic` settable via signup metadata; `fleet_manager`/`support_agent`/`admin` are never client-settable).
- **Migration 0005** (Sep 5, live): a driver couldn't read *any* field of the mechanic assigned to their own job — not even a name — until this added a scoped `profiles` SELECT policy (matched-job only). Found while wiring `SupabaseJobsRepository`, not by a separate audit pass.
- **A payments-insert attempt was caught and reverted before shipping, not after**: `payments` has no client insert policy at all, by design — a first draft of `pay()` tried to insert a row anyway; fixed to stay honestly mocked instead of loosening that boundary for convenience.
- **Migration 0010** (Sep 5, live): the mechanic-rating-recompute trigger and the 0003 self-write-block trigger would otherwise have fought each other — `auth.uid()`/`current_role()` reflect the original client's JWT for the whole transaction, so the guard trigger couldn't just tell "internal recompute" from "mechanic editing their own row" by role alone. Fixed with `pg_trigger_depth() > 1` (a nested, trigger-driven update, not a direct client one) — the direct-self-write block still holds, verified by the same logic that already passed live testing in 0003.

**Hardening done and verified live Sep 7 (ADR-11, migrations 0011–0018):**
- **A real bypass found and fixed**: the first version of fleet-manager approval was app-routing-only — a fleet driver could write `status='accepted'` directly to their own job and skip the manager entirely. Confirmed live, then closed with a trigger (`prevent_fleet_gate_bypass`, migration 0015) blocking anyone but a fleet_manager/support_agent/admin from advancing a job out of a pending-fleet status (cancelling your own request stays allowed).
- **A real RLS recursion bug found and fixed**: the new mechanic-pool policy's `offers_towing` check queried `mechanic_profiles`, whose own "matched driver reads" policy queries back into `jobs` — Postgres caught the cycle as an error rather than misbehaving silently. Fixed with a security-definer helper (`mechanic_offers_towing()`), same pattern as `current_role()`/`current_fleet_id()`.
- **A real NULL-logic bug found and fixed**: `create_followup_repair_job()`'s first draft compared `orig.mechanic_id = auth.uid()`, which evaluates to NULL (not false) whenever `mechanic_id` is null — three-valued SQL logic then let an unrelated caller's request through undetected. Fixed by coalescing each comparison to `false` before combining them.
- `quotes.mechanic_id` (previously `not null`) is now nullable with a new `towing_company_id` column and a check constraint requiring exactly one — a towing company's quote previously had no honest column to live in at all.

**Still open (real gaps, not yet built):**
- **Verification-review enforcement — deliberately not built, not just delayed.** A migration adding this (Storage bucket + `verification_reviews` insert policy + gating mechanic dispatch on `status='approved'`) was drafted and then reverted on purpose (Sep 5): real verification needs a government/authority API to confirm a document is genuine, which doesn't exist yet; a manual-review stand-in risked being thrown away, and the dispatch-gating half would have permanently blocked every mechanic (including test accounts) since nothing would ever mark a review approved. Revisit at the end of the build, alongside Stripe Connect (§20).
- Payment writes are already locked to support/admin (i.e., meant for a service-role Edge Function) — but that Edge Function doesn't exist yet, so there's currently no way to mark a payment paid at all, which is safe (fails closed) but incomplete. Also deferred to the end of the build (§20).
- Storage bucket policies — not designed yet, since no buckets exist yet.
- Rate limiting / abuse controls on request creation, negotiation, chat — not addressed.
- **Pricing/cancellation/dispute abuse controls (ADR-10)** — none of it built: no payout-holdback window (mechanics would be paid instantly the moment a payout mechanism exists at all), no structured cancel-reason capture, no GPS-at-arrival corroboration, no chat keyword scan for off-platform circumvention, no per-user cancellation-rate tracking. Full policy and schema plan: `docs/callusta-pricing-cancellation-dispute-policy.md`. Worth building alongside Stripe Connect (§8/§20) rather than after — a payout that already fires instantly on completion is much harder to retrofit a hold window onto than one designed with the hold from the start.
- **Conduct/safety boundary** — not yet reflected anywhere in a ToS or in the `/support` design: today nothing distinguishes a transactional dispute from a personal-safety report, so there's no structural guardrail stopping support from being expected to "resolve" something it has no authority to (ADR-10 draws this line explicitly).
- **Fleet-manager escalation only reaches someone already looking at the dashboard** — the Sep 7 "notify again" flow (ADR-11) beeps/banners live in an open `/fleet` browser tab, but there's no real push/SMS/email channel to a fleet manager who isn't there. Honest, stated limitation, not silently assumed away — see `docs/callusta-complete-job-workflow.md` §13.5.

---

## 12. Backend

Modular monolith realized as **Supabase project + Edge Functions**, not a separately hosted API service (ADR-1, ADR-8). "Modules" (Dispatch, Jobs, Payments, Chat, Notifications from the original SAD diagram) map to: RLS-gated tables for anything a real user does directly, and Edge Functions (§8) for anything needing a privileged key or cross-cutting logic. No servers to patch, monitor, or scale by hand — consistent with the standing solo-maintainer constraint in project memory.

---

## 13. AI

**Used:** translation only (6-language UI, hand-rolled i18n — not even an AI call at runtime, just pre-written translated strings). No AI inference happens in the running app today.

**Deliberately excluded from V1, with reasoning already in SAD §5:** AI issue diagnosis, AI cost/duration estimate, AI failure prediction (liability risk in a roadside-breakdown context, real inference cost, no defensible accuracy guarantee, no revenue tie-in), AI parts-store recommendation (no live inventory integration exists to make it useful). Nothing about the current build blocks adding these later if the calculus changes — they're just not in this build.

---

## 14. Cloud & Infrastructure

| Component | Where | Status |
|---|---|---|
| Supabase project | `keuqxbdncybcbsgygews`, us-west-2 | ✅ Live, free tier (auto-pauses after ~1 week idle — resume with a dashboard click, no data loss) |
| `callusta-backoffice` hosting | ⬜ Not deployed anywhere yet | Next.js — Vercel is the natural fit (zero-config for this stack), not yet decided/done |
| `callusta-app` distribution | Expo Go (dev) today | EAS Build for real TestFlight/Play Store distribution is ⬜ planned, needed before this can reach real users off-device |
| Custom domain | ⬜ Not set up | Needed once the back office is actually deployed |

---

## 15. Scalability

Per SAD §9 (unchanged): the app tier is stateless by construction (Supabase handles connection pooling/scaling; both client apps are stateless request issuers), so scale-out is a Supabase plan upgrade, not an architecture change. Database scaling (indexing — already added on the hot columns: `jobs.driver_id`/`mechanic_id`/`status`/`fleet_id`, `quotes.job_id`, `reviews.job_id`, `chat_messages.job_id,created_at` — read replicas, caching) is handled independently of "module" count, same reasoning as before, just realized via Supabase's managed Postgres instead of a self-run one. Matching stays simple radius+category (ADR-5) — deliberately not an optimization engine — until real multi-metro volume data says otherwise.

---

## 16. How Mechanics Join

**Today (built):** Welcome → role select "Mechanic" → signup form (name, email, password, cert photo picker, years experience, services offered, service radius, mobile-capable) → real Supabase Auth account created → real `mechanic_profiles` row created with the real data → email confirmation → first login.

**Not yet real:**
- The cert photo isn't uploaded anywhere (Supabase Storage ⬜ planned) — currently just a local device URI, discarded.
- Nothing reviews or approves the mechanic before they can receive jobs — the `verification_reviews` table exists but nothing writes to or reads from it yet. **This means, as built today, a mechanic could complete signup and (once the dispatch pool is wired) start receiving real job broadcasts before any human has looked at their certification** — a real pre-launch gap, called out here plainly, not softened.
- `availability` toggle exists in the schema but the UI toggle doesn't write to it yet.

### Recommended real-world join flow (⬜ target state, not built)
1. Signup (as above, already real).
2. Cert photo → Supabase Storage, row created in `verification_reviews` (status `pending`).
3. Support agent reviews in the `/support` queue (⬜ not built) → approves/rejects.
4. Only on `approved` does the mechanic profile become eligible for `dispatch-broadcast` (⬜ Edge Function, §8).
5. Mechanic toggles `availability` on when ready to work.

---

## 17. How Fleets Join

**Today (built):** a fleet doesn't "join" as its own entity yet — a company driver merely *declares* a fleet name + MC/DOT number at signup (`profiles.declared_fleet_name`/`declared_fleet_mc_dot`), which is free text, not a link to a real `fleets` row. This matches SAD §7's explicit design ("a declaration, not a fleet account") — `fleets` stays admin-provisioned on purpose (no insert policy exists for anyone but a service role).

### Recommended real-world join flow (⬜ target state, not built)
1. Call Usta ops (support/admin) creates a real `fleets` row for a signed carrier — name, MC/DOT, billing contact, `approval_threshold`, `net_terms_days` (all columns already exist).
2. Ops matches declared driver signups (`declared_fleet_name`/`declared_fleet_mc_dot`) to that real fleet, sets `profiles.fleet_id` and inserts a `fleet_drivers` row (both currently only settable by admin/service role, by design — a driver can never self-link to a fleet, closing an obvious fraud path where someone claims a fleet they don't belong to for free repairs).
3. Someone at the carrier gets a `fleet_manager` role account (manual grant today, ⬜ admin UI planned) to log into `/fleet`.
4. From there on, that fleet's over-threshold quotes route to their approval queue (⬜ not built) and their invoices accrue in `fleet_invoices` (⬜ nothing creates these yet either).

This is a real two-sided onboarding process (driver declares → ops verifies & links → fleet manager gets access) that doesn't exist as a workflow yet, only as a data model that's ready for it.

---

## 18. User Experience

- **Design system:** warm ink/paper/accent palette (`src/theme.ts`), consistent card/chip/pill components (`src/components/ui.tsx`) shared across every screen.
- **i18n:** 6 languages, typed against English's exact shape so a missing key is a compile error, not a silent fallback. RTL for Arabic (text/row direction; full icon-mirroring is a known, accepted gap).
- **Core UX principle (from SAD §2):** a truck breakdown is high-stress and time-critical — every driver-facing flow is optimized for speed-to-mechanic and price certainty before commitment, not feature breadth. This is why AI diagnosis, loyalty programs, and other "nice to have" features stayed out of V1 (SAD §5).
- **Consistency mechanisms already in place:** one real `CancelSheet` used everywhere a job can be cancelled (not three different bare links); one real issue-taxonomy helper (`describeIssue()`) so every screen shows the same, correctly localized problem summary instead of each screen guessing independently.

---

## 19. Admin Portal

Covered in detail in §3.4 and §16/§17's "recommended flow" sections. In one paragraph: the admin role is a superset of fleet_manager + support_agent, currently the only way any of the back office's privileged actions (granting roles, linking a driver to a fleet, approving a mechanic's verification) can happen — and today, all of those happen by hand via direct SQL, not through any UI. Building a real `/support` verification-review queue is the single highest-leverage next back-office feature, because it's the one thing standing between "anyone can sign up" and "only reviewed mechanics take real jobs" — everything else in the admin/fleet portal is important but not safety-critical the way that one is.

---

## 20. Consolidated Next Steps (priority order)

> **Sequencing decision (Sep 5):** verification (driver license / mechanic cert review) and Stripe Connect (payments) both move to **the very end** of this list, reversing their earlier priority-1/5 positions. Reasoning, in the user's own words: *"we climb the workflow not jump... in the case of verification for the docs we need to wait for now"* — because real document verification needs a government/authority API to actually confirm a license or certification is genuine, not a human-review queue as a permanent answer, and building that queue now risked getting thrown away once a real API is chosen. It's also a hard *testing* blocker: a first draft gated mechanic dispatch on `verification_reviews.status = 'approved'`, which would have permanently blocked every mechanic (including test accounts) since nothing would ever approve one — drafted, then deliberately reverted before it ever ran, not shipped and later regretted. Everything else below is fair game now, in roughly the order that keeps "climbing" the existing job lifecycle rather than jumping to an unrelated area.

1. **`SupabaseJobsRepository`/`SupabaseMechanicRepository`** — ✅ **Done (Sep 5).** `callusta-app`'s fixture-backed data layer is real now: job creation, the open broadcast pool, claim, on-site assessment/mobile-vs-shop, firm quotes (no negotiate, per ADR-10), accept/decline, cancellation, chat, ratings. Migration 0005 (matched-driver-reads-mechanic-profile) shipped alongside it. Payments stayed mocked on purpose (see §11).
2. ~~Job photo/video Storage~~ — ✅ **Done (Sep 5).** Real `job-media` bucket (migration 0006), uploaded at request time, mechanic sees a thumbnail/video-attached indicator via a signed URL on `MechanicJob`.
3. ~~ADR-10's range-disclosure gate~~ — ✅ **Done (Sep 5), migration 0007.** Claiming a job now requires disclosing a range + reasoning in the same step (`MechanicJob`'s new `range_input`/`awaiting_range` stages); the driver reviews and accepts/declines it on `Matching` before the mechanic is cleared to travel (`acceptRange`/`declineRange`). `cancelled_by` is now written on every real cancel path. **Not built in this pass**: the fuller cancellation-billing-*amount* calculation (§4 of the pricing doc) — there's no real charging yet for it to adjust, and `cancel_reason_code`'s structured vocabulary (CancelSheet's existing reason keys weren't reconciled with the policy doc's enum; a small follow-up, not urgent while nothing consumes it).
4. ~~Mechanic location tracking~~ — ✅ **Done (Sep 5), migration 0008.** Real `mechanic_profiles.lat`/`lng`/`location_updated_at`, pinged via `expo-location` (new dependency, Expo Go-compatible) every ~20s while available. Drives a real haversine ETA + moving pin on Matching/Tracking, and a real radius filter on the mechanic's own open-pool view. **Still not built**: the `dispatch-broadcast` Edge Function itself — matching stays "the open pool, first to claim, client-side-filtered by distance," not a server-side push broadcast (needs Expo Push, §20 item 8, to mean anything beyond a filtered list anyway).
5. ~~Fleet dashboard~~ — ✅ **Done (Sep 5), migration 0009.** Real spend summary (from quotes, not invoices — see §3.3), a real Approve/Decline queue (new fleet_manager UPDATE policy on `jobs`, new fleet_manager SELECT policy on `quotes` — neither existed before), driver roster, invoice history. Also fixed a real bug found while building this: `SupabaseJobsRepository.requestHelp()` never set `jobs.fleet_id` at all.
6. ~~Support dashboard — tickets & lookup~~ — ✅ **Done (Sep 5).** Real ticket queue (assign/resolve) and real user/job lookup. No migration needed — support/admin RLS already covered both tables. Ticket queue has no real data source yet (nothing creates a `support_tickets` row in `callusta-app`) — flagged in the page itself, not hidden. The verification-review half of `/support` stays deferred per the note above.
7. ~~Mechanic rating aggregation~~ — ✅ **Done (Sep 5), migration 0010.** A trigger, not an Edge Function (pure aggregation, no privileged external call — one less thing to deploy/operate). Also fixed a real interaction the 0003 self-write-guard trigger would have had with this one (see §11).
8. ~~Fleet-gating overhaul + Towing Company role (ADR-11)~~ — ✅ **Done (Sep 7), migrations 0011–0018.** Bigger than a normal single line item — closer in size to item 1 than a follow-on. Real DB-enforced fleet-manager approval at all three gates (no threshold), Towing Company as a first-class role with priority-then-fallback dispatch, tow-to-repair auto-continuation, and a silent-timeout escalation flow. Two real bugs (an RLS recursion loop, a NULL-logic auth bypass) caught by live testing and fixed before being called done. Full detail: `docs/callusta-complete-job-workflow.md`. **Not built in this pass**: real push/SMS/email to an unresponsive fleet manager (§13.5's stated limitation); the "no towing company accepts a tow-only request" dead-end fallback; whether a fleet-sponsored driver can ever pay personally instead of the fleet rail; towing-company pricing-model detail (§23 of the workflow doc).
9. **Real Expo Push** — replacing the toast simulation. **Blocked**: needs an Expo/EAS account linked to this project (not sorted out yet) — confirm that exists before starting.
10. **EAS Build + hosting** — get both apps distributable off-device (TestFlight/Play Store, Vercel for the back office). Same Expo/EAS account dependency as item 9.
11. **Verification review loop** (moved from priority-1) — write `verification_reviews` rows on signup, build the `/support` queue UI, gate mechanic dispatch-pool eligibility on `approved` status. Do this once a real verification authority/API is chosen, not before.
12. **Stripe Connect** (moved from priority-5) — card payments, mechanic KYC/payout, fee split, plus the ADR-10 payout-holdback window and cancellation-billing logic, **now also covering the tow payment paths and the range→service→firm-price→payment sequencing ADR-11 requires** (a ComCheck/EFS code is issued against a specific dollar amount, so nothing can charge before the relevant gate clears). Build the hold window into the payout Edge Function from day one — retrofitting it onto an already-instant payout is harder than designing it in.
