# Call Usta — Technical Status & Next Steps

**Prepared:** 2026-09-03
**Scope:** honest engineering breakdown of both codebases — what's real, what's scripted, what's missing, and the concrete path to a live product. Companion to `docs/architecture/SAD.md` (architecture/decisions) and `docs/callusta-roadmap.md` (client-facing version of this same story).

> **Old. The current status is in [STATUS.md](STATUS.md).** Stale since 2026-09-05; `docs/callusta-technical-blueprint.md` §20 replaced it then. Steps 1-2 below (provision Supabase, real auth) are done; `SupabaseJobsRepository`/`SupabaseMechanicRepository` (Step 2's other half) are also done now — job creation, broadcast pool/claim, quotes (firm, no negotiate), cancellation, chat, ratings are real. Verification review (mentioned under Step 1/§5 below) and Stripe Connect (Step 3) are both deliberately deferred to the end of the build now, not next — see the blueprint's §20 sequencing note. This file is kept for history, not as the current build order.

---

## 1. The two codebases, in one paragraph each

- **`callusta-app/`** — the Expo/React Native driver+mechanic mobile app. This is what was demoed to win the contract. It is a **fully scripted demo**: every screen, flow, branch, and edge case works, but all data is local fixtures (`src/data/fixtures.ts`) and every "backend call" is a `setTimeout`-based fake behind a `JobsRepository` interface. **There is no server, no database, and no real authentication anywhere in this app.**
- **`callusta-backoffice/`** — a Next.js 16 + Supabase web app, started *after* the contract was won, for the two roles who don't belong in the mobile app: fleet managers and internal support/ops staff. This is the **opposite** situation: real Supabase Auth, real session handling, real Postgres schema with Row-Level Security — but **no Supabase project actually provisioned yet**, and no business features (dashboards, ticket queues, invoice views) built on top of the skeleton.

Neither app talks to the other, and neither talks to a shared backend yet — there isn't one. That's the core of "where we are."

---

## 2. Where we are — detail

### 2.1 `callusta-app` (driver/mechanic mobile demo)

**Fully built (per docs/architecture/SAD.md §10a):**
- Full onboarding: role select, login/signup (mock — any input accepted), document upload (driver's license / ASE cert) via the real device photo picker, employment-type + fleet declaration, mechanic service-radius + mobile-capable fields.
- Full driver flow: Home (request creation with category→subcategory picker, photo/video attach, description, blocking-traffic flag) → Matching (real map, haversine ETA) → Quote (accept/negotiate/decline, real renegotiate loop) → FleetApproval (conditional) → Tracking (live map, cancel) → Chat → Payment (3-way fork: card / ComCheck-EFS / fleet net-terms) → Invoice (real PDF via `expo-print`, share sheet, rating).
- Full mechanic flow: Dashboard → Job (accept/decline, on-site assessment, mobile-vs-shop branch, tow sub-flow) → Tracking (own status stepper) → payout screen.
- Edge cases scripted deliberately: no mechanic available, mechanic declines, fleet declines.
- 6-language i18n (en/es/pa/ar/ru/uk), hand-rolled (no package) specifically to avoid a native-module dependency that would break Expo Go.
- Real maps (`react-native-maps`), real haversine distance/ETA math, toast-style push-notification simulation, branded app icon/splash.

**What's structurally important for "how to continue":**
- Every single data access point (`requestHelp`, `getQuote`, `acceptQuote`, `negotiateQuote`, `pay`, `verifyComcheckCode`, `billFleet`, `requestFleetApproval`, `cancelJob`, `getChatMessages`) is already isolated behind the `JobsRepository` interface in `src/data/jobsRepository.ts` (ADR-4). This was a deliberate bet: **the screens never need to be rewritten** — only a new class implementing `JobsRepository` against real Supabase/Firebase calls needs to be written and swapped in for `FixtureJobsRepository`.
- `AuthScreen.tsx` is pure UI with local `useState` — it doesn't call anything resembling an auth API. This is the biggest gap: unlike the data layer, **auth was never abstracted behind an interface**, so wiring real auth here is new work, not a swap.

**What does not exist at all in `callusta-app`:**
- Any network call, any backend SDK (no Firebase, no Supabase, no Stripe client), any persisted user identity, any real device push token registration, any server-side validation of anything.

### 2.2 `callusta-backoffice` (fleet + support web app)

**Real and working:**
- Supabase Auth via `@supabase/ssr`, correctly split three ways (this is the part worth being precise about, see §4):
  - `src/proxy.ts` — Next.js 16's renamed `middleware.ts`; runs on every request, refreshes the session, redirects unauthenticated users to `/login`. This is the **coarse gate** (logged in or not).
  - `src/lib/auth/require-role.ts` — called from each section's `layout.tsx`; the **fine-grained gate** (right role or not). Wrong-role users are redirected to *their own* home (`roleHome()`), not shown a 403.
  - `src/lib/supabase/{server,client,middleware}.ts` — separate Supabase client constructors for Server Components/Actions, Client Components, and the proxy — each following Supabase's current SSR guidance (e.g. `getUser()` not `getSession()` in the proxy, because `getUser()` revalidates against Supabase Auth instead of trusting the cookie).
- Database schema (`supabase/migrations/0001_init_backoffice.sql`), not yet run against any real project:
  - `profiles` (1:1 with `auth.users`, auto-created by a trigger, `role` defaults to `driver` — **no self-elevation to fleet_manager/support_agent/admin is possible from the signup form**, has to be raised manually via SQL or, later, an admin tool).
  - `fleets`, `fleet_drivers`, `fleet_invoices`, `support_tickets`, `verification_reviews` — all with RLS policies already written (see §5).
  - Two `security definer` helper functions (`current_role()`, `current_fleet_id()`) so RLS policies can check "what's my role" without the classic self-referencing-policy recursion trap.
- Routing skeleton: `/login`, `/`, `/fleet` (role-gated to `fleet_manager`/`admin`), `/support` (role-gated to `support_agent`/`admin`), `/no-access` (landing page for a logged-in driver/mechanic account, which shouldn't exist here at all but is handled gracefully if it does).

**Explicitly not built yet (from the repo's own README):**
- No Supabase project is actually provisioned — `.env.local` has never been filled in, so this has never run against a real database.
- `/fleet` and `/support` are literally one-paragraph placeholder pages each (`src/app/fleet/page.tsx`, `src/app/support/page.tsx`) — no dashboards, no ticket queue, no invoice view, no spend summary.
- The mobile app's real schema — `jobs`, `quotes`, `payments`, `reviews`, `chat_messages` (SAD §7) — doesn't exist as a migration anywhere. This is referred to in the README as "Step 0."
- No git history on either repo (`git log` returns "no commits yet" for both `callusta-app` and `callusta-backoffice`) — worth committing an initial snapshot before doing anything else, purely so future changes are diffable and there's a rollback point.

---

## 3. What's left — organized by dependency order

This is the actual build order; each item unlocks the next, not a wishlist.

### Step 0 — Provision the real backend (blocks everything else)
1. Create the real Supabase project (README already documents this — free tier, no cost until upgraded).
2. Run `0001_init_backoffice.sql` against it.
3. Write and run the **second migration** for the mobile-app schema: `jobs`, `quotes`, `payments`, `reviews`, `chat_messages`, plus `mechanic_profiles` and `vehicles` per SAD §7. This is unstarted — no draft exists yet.
4. Fill in `.env.local` for `callusta-backoffice`, and add the equivalent Supabase client wiring to `callusta-app` (currently has zero backend SDK dependency at all — `@supabase/supabase-js` isn't even in its `package.json`).

### Step 1 — Real auth (mobile side is the actual gap)
The backoffice's auth is already real and correctly structured (§4). The mobile app's is not. Concretely:
- Add `@supabase/supabase-js` to `callusta-app` (React Native needs the plain JS client + `AsyncStorage`/`SecureStore` for session persistence — not `@supabase/ssr`, that package is Next.js/cookie-specific).
- Replace `AuthScreen.tsx`'s local `useState` login/signup with real `supabase.auth.signUp()` / `signInWithPassword()` calls.
- Decide the driver/mechanic role split at the schema level: reuse the same `profiles.role` enum as the backoffice (already has `driver`/`mechanic` as valid values — this was clearly planned for, since `role-home.ts` explicitly routes those two roles to "no business in the back office, they live in the Expo app").
- Wire document upload (driver's license, ASE cert) to Supabase Storage instead of just holding a local `Image` URI — and connect it to the `verification_reviews` table that already exists in the schema but nothing writes to yet.

### Step 2 — Implement `JobsRepository` for real
Because of ADR-4, this is mechanical, not risky:
- Write `SupabaseJobsRepository implements JobsRepository` against the Step 0 schema.
- Swap the single line `export const jobsRepository: JobsRepository = new FixtureJobsRepository();` to the new class.
- Every screen keeps working unchanged — this was the entire point of the interface boundary.
- Real-time bits (live mechanic location on Matching/Tracking) become Supabase Realtime (Postgres changes) or a dedicated `locations` table polled/subscribed — SAD originally scoped this as Firebase Realtime DB, but since the backoffice already committed to Supabase (not Firebase), the pragmatic call is **stay on Supabase for consistency** — one managed backend, not two. Flag this as a decision to confirm, not something already decided in docs/architecture/SAD.md (SAD §6 still names Firebase as the backend recommendation, written before `callusta-backoffice` existed and committed to Supabase).

### Step 3 — Payments (Stripe Connect, ADR-3/6/7)
Nothing exists yet. In order:
- Stripe Connect account creation + KYC onboarding flow for mechanics (Standard or Express connected accounts).
- `card` path: PaymentIntent creation server-side (Supabase Edge Function, since there's no other backend), confirm client-side.
- `comcheck_efs` path: this is explicitly scoped as **mocked in V1** (ADR-6) — a real Comdata/EFS/TCheck integration is a post-award task, not required to leave the demo phase.
- `fleet_direct_bill` path: no Stripe charge; writes a row to `fleet_invoices` (table already exists) and the Payments module has to track the float (Call Usta pays the mechanic out before the fleet's invoice clears) — this liability is called out in ADR-7 as real and not yet engineered anywhere.
- Mechanic payout via Stripe Connect transfers, fee split applied.

### Step 4 — Fleet & Support features (the roadmap's "what comes next")
Per `docs/callusta-roadmap.md`, this is explicitly an open question for the client: build fleet billing tools or support/ops tools first. Both are one-paragraph placeholders today. Candidate page inventory for each (from the backoffice README, referencing a "Chassis doc" that isn't in this repo — worth locating or re-deriving if it's been lost):
- **Fleet:** spend summary, pending-approval queue (ties to the `fleetApprovalThreshold` flow already built in `callusta-app`), driver roster, invoice history.
- **Support:** open ticket queue, unreviewed verification-document queue (ties to `verification_reviews`), user/job lookup.

### Step 5 — Notifications, maps key, polish
- Real push notifications (Expo Push) replacing the in-app toast simulation.
- Real Google Maps Platform API key — not needed until this becomes a standalone/EAS build (Expo Go's bundled testing key covers the demo).
- Punjabi translation native-speaker review; Arabic full RTL icon-mirroring — both explicitly flagged as pre-existing, non-blocking gaps in SAD §10a.

---

## 4. Auth — current state and the model to continue with

Two separate auth surfaces, correctly kept separate (drivers/mechanics never belong in the back office and vice versa — enforced by `roleHome()`):

| | `callusta-backoffice` | `callusta-app` |
|---|---|---|
| Provider | Supabase Auth (email+password) | None — local form state only |
| Session storage | Cookies, via `@supabase/ssr` | N/A |
| Coarse gate | `proxy.ts` on every request | N/A |
| Fine gate | `requireRole()` per route tree | N/A |
| Role source | `profiles.role`, defaults to `driver`, never self-elevated | Would need the same table |
| Token validation | `getUser()` (revalidates against Supabase), not `getSession()` (trusts the cookie) — this distinction is already correctly applied and worth keeping as the standard everywhere auth is checked | N/A yet |

**The one real decision left on auth:** whether `callusta-app` gets its own Supabase Auth flow (recommended — same project, same `profiles` table, same `app_role` enum already has `driver`/`mechanic` as valid values, so this is really just "use what's already there") versus something bespoke. Given the backoffice already committed to Supabase and the schema was clearly designed with mobile roles in mind (`role-home.ts`'s driver/mechanic branch, the README's Step 0 description), there's no real alternative worth considering — this is confirmation, not an open design question.

---

## 5. Protection / security plan

**What's already real (backoffice):**
- Row-Level Security is enabled on every table in `0001_init_backoffice.sql` — the database itself enforces access, not just application code. Concretely:
  - `profiles`: a user reads their own row; `support_agent`/`admin` read all; a `fleet_manager` reads only their own fleet's driver rows.
  - `fleets`: a fleet manager reads only their own fleet; support/admin read all.
  - `fleet_invoices`: fleet manager reads their own fleet's invoices (read-only); only support/admin can write — **by design**, because real invoice creation is meant to run through a service-role Edge Function once the jobs table exists, not from a user-facing insert.
  - `support_tickets`, `verification_reviews`: support/admin full access; a user can read their own verification review (so a driver/mechanic could eventually see "your license is pending review") but not write it.
- `security definer` helper functions (`current_role()`, `current_fleet_id()`) avoid the self-referencing-RLS-policy recursion trap — a known Postgres/Supabase gotcha, already handled correctly.
- No client-side-only role gating anywhere in the backoffice: every gate re-checks server-side (`requireRole()` runs in a Server Component, can't be bypassed by disabling JS or spoofing a client value).

**What's not designed yet and needs to be, in priority order:**
1. **RLS for the not-yet-created mobile schema** (`jobs`, `quotes`, `payments`, `chat_messages`, `reviews`) — the pattern to follow is already established (owner reads/writes own rows; matched mechanic reads the job they're assigned to; support/admin read all) but none of it is written. This is the single biggest open security-design task.
2. **Payment security** — PaymentIntent/charge creation must happen server-side (Supabase Edge Function with the service role key, never the anon key client-side) once Stripe Connect work starts; Stripe webhook signature verification for payment-status updates.
3. **Storage policies** for uploaded documents (license, ASE cert) and job photos/videos — bucket-level RLS so a driver can't read another driver's uploaded license, mirroring the `profiles` pattern.
4. **Verification-review workflow enforcement** — the table exists and has RLS, but nothing currently writes `pending` rows on signup or gates a mechanic from receiving job broadcasts until `status = 'approved'`. Right now, per the client_req and roadmap, "reviewing new driver/mechanic sign-ups and credentials before anyone can take a job" is a stated requirement not yet wired to anything — a mechanic in the current design could theoretically go live before any human reviews their cert, once real auth lands.
5. **Rate limiting / abuse controls** on request creation, negotiation loops, and chat — not addressed anywhere yet; low priority until real traffic exists, but worth a line item before public launch.

---

## 6. API calls — current state

There are currently **zero real API calls anywhere in this project.** Both "backends" today are:
- `callusta-app`: `setTimeout`-based fakes returning fixture data, behind the `JobsRepository` interface.
- `callusta-backoffice`: real Supabase calls, but only for auth/profile lookups (`signInWithPassword`, `auth.getUser()`, a `profiles` select) — no business-data endpoints exist because no business-data tables exist yet.

The path forward is **not** "build a REST/GraphQL API layer" — per SAD §6/ADR-1, the architecture deliberately avoids that: Supabase's auto-generated PostgREST API + RLS *is* the API layer, called directly from client/server code via `supabase-js`, with Edge Functions reserved for the few operations that need to run with elevated privilege (invoice creation, Stripe charge creation, payout triggering). This keeps the "modular monolith, no separate API service to run and monitor" principle from the original SAD intact even though the concrete vendor shifted from Firebase to Supabase.

---

## 7. Summary — how to continue, in order

1. Provision a real Supabase project; run the existing migration; write and run the mobile-schema migration (jobs/quotes/payments/reviews/chat) — currently the single blocking gap.
2. Add real Supabase Auth to `callusta-app` (reusing the backoffice's `profiles`/`app_role` design), replacing `AuthScreen.tsx`'s mock state.
3. Implement `SupabaseJobsRepository` against the new schema and swap it in for `FixtureJobsRepository` — screens don't change, by design (ADR-4).
4. Write RLS policies for the new tables, following the pattern already established in `0001_init_backoffice.sql`.
5. Wire Stripe Connect (card path first — it's the common case; ComCheck/EFS stays mocked per ADR-6; fleet net-terms needs the float-liability handling from ADR-7).
6. Confirm with the client which of Fleet tools vs. Support tools to build first (this is an open question they were explicitly asked, per `docs/callusta-roadmap.md`), then build real pages behind the already-working role gates.
7. Swap in a real Google Maps Platform key and Expo push notifications once this moves to a standalone/EAS build.
