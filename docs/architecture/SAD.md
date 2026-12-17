# Call Usta — Software Architecture Document (SAD)
**Status:** Pitch/Demo phase — v0.1
**Purpose of this document:** win the build contract by showing a working demo and a defensible architecture, not just a proposal.

---

## 1. Executive Summary

Call Usta connects truck drivers with mobile repair technicians — "Uber for trucks." The client's spec (`docs/product/client_req.md`) is a broad feature wishlist; this document scopes it into a fundable, buildable V1, explains the architectural decisions behind that scope, and lays out the demo that proves it.

The core positioning: a small, unfunded team wins by cutting scope intelligently and delegating undifferentiated engineering work to managed services — not by promising everything in the client's list. Every exclusion in this document is a deliberate decision, stated with its reasoning, not a gap.

## 2. Problem & Goals

A truck breakdown is high-stress, time-critical, and safety-relevant. The product's job is to get a qualified mechanic to the driver as fast as possible, with trust (verified mechanics, transparent pricing, secure payment) as the second-order goal. Everything in V1 serves one of those two goals. Features that don't — AI diagnosis, fleet dashboards, loyalty programs — are explicitly deferred.

## 3. Personas

- **Driver** — needs a mechanic fast, wants price certainty before committing, is not going to fill out a long form mid-breakdown.
- **Mechanic** — independent or small shop, wants qualified job leads near their location, wants to get paid reliably and fast.
- **Fleet manager** (V2+) — cares about spend visibility and driver oversight across many trucks, not urgency.

## 4. Scope & Phasing

### V1 (build target — this is what the demo represents)
1. Driver & mechanic registration with basic identity verification.
2. One-tap emergency request with GPS location.
3. Nearest-qualified-mechanic matching (simple radius + category match, not an optimization engine).
4. Live map: driver sees mechanic location + ETA; mechanic sees driver location.
5. Job lifecycle: Request received → Accepted → On the way → Arrived → Repairing → Completed.
6. Quote before commit (mechanic sets price; driver accepts/declines).
7. In-app chat (text). Voice calling deferred to V2 — see §5.
8. Payments via Stripe Connect: driver pays in-app, platform takes a cut, mechanic is paid out.
9. Digital invoice generated on job completion.
10. Ratings & reviews.
11. Push notifications for status changes.
12. Photo upload (driver documents the problem for the mechanic — not for AI analysis, just for human review).
13. Multi-language UI (English, Spanish, Punjabi, Arabic, Russian, Ukrainian) — sized to the languages actually spoken in the US trucking workforce (see §5 Sep 1 amendment), not just the in-chat AI translation already covered in the exclusions table below.
14. Structured issue capture — category with an optional, real-terminology subcategory picker (e.g. Electrical → "Won't start / dead battery") — so the mechanic gets a specific, actionable problem description instead of a bare category chip, without forcing a driver who doesn't know the cause to guess.
15. Cancellation, as a first-class flow at any stage (searching, quoted, en route) — confirmation + optional reason, not a bare link.

### V2 (post-launch, funded by V1 traction)
- In-app voice calling with number masking.
- Fleet accounts (multi-driver, company billing, manager approvals).
- Scheduled (non-emergency) repairs.
- Favorite mechanics, promo codes, loyalty/referral.
- Parts marketplace integration — beyond the original revenue-diversification case, this also closes a real verification gap named in ADR-10: today a mechanic's claimed parts cost is an unverifiable typed-in number (see `docs/callusta-pricing-cancellation-dispute-policy.md` §12).
- Offline mode.

### V3 (scale phase)
- Multi-metro expansion, mechanic supply-side tooling (team accounts, tax reports, analytics).
- Subscription tiers (Driver Premium, Mechanic Pro).
- Multi-language beyond translation (full localized UI).

## 5. Explicit Scope Exclusions & Why

This section exists on purpose — it's the strongest differentiator against a proposal that just restates the client's full wishlist.

| Cut from V1 | Reasoning |
|---|---|
| **AI issue diagnosis, AI repair cost/duration estimate, AI failure prediction** | A confident-but-wrong AI answer in a roadside-breakdown context is a liability problem, not a convenience one — drivers under stress will act on it. It also scales inference cost linearly with usage while producing no revenue and no defensible accuracy guarantee. High cost, no reliable return. |
| **AI parts-store recommendation** | Depends on live inventory integrations that don't exist yet for this market; premature without partner data. |
| **Voice calling (V1)** | Requires number-masking infra (Twilio) correctly wired to job state; chat covers the core communication need for V1 without that complexity. Added in V2. |
| **Fleet features** | Different buyer (company procurement, not an individual driver), different sales motion, different data model (multi-driver orgs). Belongs after the core marketplace is proven. |
| **Loyalty, referral, promo codes, wallet credits** | Retention mechanics for a product that doesn't have retained users yet. Premature. |
| **Offline mode** | Real engineering cost (local queueing, conflict resolution) for an edge case; not a launch blocker for a single-metro pilot. |

AI is *kept* for translation (and optionally conversation summarization) — low-risk, because it's not advising anyone on anything; it's just making existing human communication easier to read.

> **Scope amendment (Aug 21):** a basic mechanic back office (availability toggle, earnings history, payout-after-fee tracking) and document upload during signup (driver's license; mechanic ASE/trade certification + years of experience + services offered) were added back into the demo after an explicit call to include them — narrower than full "Mechanic Pro" analytics/tax-report tooling, but a real, working slice of it rather than a mention in a features list.

> **Scope amendment (Aug 29):** the job lifecycle gained a real branch and a real payment fork, both pulled from how the industry actually runs breakdowns, not from a guess. (1) After on-site assessment, the mechanic — not the driver — decides **mobile-repairable vs. needs-shop**; a shop repair forks into a tow sub-flow before its own quote. (2) Job creation gains **video attachment** alongside photos, plus a free-text description and a "truck blocking traffic" safety flag — matching how a real breakdown call is triaged. (3) Payment gains a real three-way fork: **card (Stripe)**, **ComCheck/EFS/TCheck code** (the draft instrument most carriers actually hand drivers for on-road expenses — see ADR-6), or **fleet net-terms billing** (no in-app charge; the fleet's back office settles later, Call Usta carries the payout float — see ADR-7). This doesn't reopen the V2 "Fleet accounts" deferral (§5) — no fleet manager portal is being built — it only lets a driver *declare* fleet-sponsored status and pick the right payment rail; a full fleet manager approval UI stays out of V1. Full workflow: [`Call Usta Workflow Blueprint`](https://claude.ai/code/artifact/afcda181-4a3f-4e33-a603-533be995d170), §6a.

> **Scope amendment (Sep 1):** brought the demo up to full parity with the written workflow blueprint (`docs/callusta-workflow-blueprint.md`/`.html`), closing three gaps the Aug 29 build hadn't reached yet: (1) **Renegotiate loop** — the Quote screen's "Driver Accepts Quote? No" branch was previously just Accept/Decline; it now has a real "Negotiate" path (counter-offer → mechanic accepts at ≥85% or counters back at the midpoint → loops back to the same quote for another Accept/Decline/Negotiate pass). (2) **Fleet approval-threshold branch** — a company driver's quote above `fleetApprovalThreshold` ($150) now routes through a new "Fleet Approval" waiting screen before repair can start, instead of skipping straight to Tracking; the decline outcome (`Job Cancelled`) is a new edge-case screen reachable via the demo menu, same pattern as the existing edge cases. (3) **Mechanic signup fields** — Service Radius and Mobile-Capable? were in the blueprint's onboarding node but missing from the actual signup form; both are now captured and shown back on the mechanic dashboard. Also fixed while in this code: an accepted counter-offer, and the payment method actually chosen, now carry through to what Payment/Invoice/the PDF receipt display (previously those screens re-read the original static quote and always said "Paid via Stripe" regardless of method).

> **Scope amendment (Sep 1, part 2):** closed the gap between "demo with scripted screens" and "feels like a real app," plus added multi-language support. (1) **Six languages** — English, Spanish, Punjabi, Arabic, Russian, Ukrainian — chosen from actual US trucking-workforce demographics (Hispanic/Latino drivers ~8% of the workforce; Punjabi-speaking and Slavic/Eastern-European driver communities both documented as fast-growing segments), not arbitrarily. Built as a small hand-rolled i18n layer (`src/i18n/`, React Context + a typed dictionary per language) rather than a package, to avoid adding a native-module dependency that could break Expo Go compatibility (ADR-2's whole rationale). Arabic gets right-to-left text alignment and row-mirroring on every screen (full RTL icon-mirroring throughout is flagged as post-demo polish, not done). Translation confidence: high for es/ru/uk/ar, lower for pa (Punjabi) — flagged in `src/i18n/pa.ts` for a native-speaker review pass before it's shown to a Punjabi-speaking audience live. (2) **Real problem taxonomy** — Home's category chips (Electrical, Engine, Brakes, Tire, Diesel, Transmission, Trailer, Reefer) now expand to an optional subcategory picker using actual repair-industry terminology researched for this (e.g. Brakes → "Air leak (hissing sound)"), with "Not sure" always first — the driver is never forced to diagnose their own truck. (3) **The request is no longer thrown away** — what the driver actually picks (category, subcategory, description, photo/video attached, blocking-traffic flag) is now real state (`currentRequest` in fixtures.ts) that Quote, MechanicJob, MechanicTracking, Payment, and the PDF receipt all read from and display — previously every one of those screens showed the same hardcoded "Electrical — dash lights failing" regardless of what was requested. Matching also lightly re-sorts nearby mechanics toward the picked category's specialty. (4) **Cancellation is a real flow** — one `CancelSheet` component (confirm + optional reason, stage-aware messaging) used from Matching, both re-dispatch edge cases, Quote's decline, and — newly — Tracking, which previously had no cancel option at all once a mechanic was en route. (5) **Push-style toast notifications** — a `ToastHost` mounted once at the app root simulates the "push notifications for status changes" V1 feature (§4 item 11) at real transition points (mechanics found, quote ready, mechanic arrived, payment complete, fleet approved) instead of screens just silently changing with nothing that reads as a notification. (6) **Real ETA math** — `src/lib/geo.ts` computes actual haversine distance between driver and mechanic coordinates for Matching's live ETA display, instead of each mechanic fixture carrying a fixed `etaMin` regardless of where the driver actually is. (7) **Settings screens** — new for both roles (language picker, notification toggle stub, log out), reachable via a gear icon on Home/MechanicDashboard; a lightweight language strip also sits on Welcome so language can be picked before logging in.

> **Scope amendment (Sep 5):** defined the pricing, cancellation, and dispute policy that the Aug 29/Sep 1 job lifecycle needed but didn't yet have — what happens when either side cancels mid-repair, what happens when a repair is disputed as wrong, and how to tell a real problem from someone gaming the system, without turning the app into a bureaucracy. Full policy and schema plan: `docs/callusta-pricing-cancellation-dispute-policy.md`; see ADR-10 below. In one paragraph: (1) pricing becomes a two-gate flow — the mechanic discloses a price **range with a reasoning comment** at job-accept (no platform estimate, ever — same liability reasoning as the AI-cost-estimate exclusion below), which the driver/fleet manager must accept before the mechanic travels; on-site, after assessment, the mechanic sets one itemized **firm** price (travel/parts/labor) that is accept-or-decline only — this retires the Sep 1 renegotiate loop, because a firm price removes the mechanic's ability to use "pay more or I stop" as leverage mid-job. (2) A genuinely new issue found mid-repair is never folded into the locked price — it becomes its own job, quoted and accepted independently. (3) Cancellation billing is read directly off which `job_status` gate was last explicitly accepted (two new statuses, `range_proposed`/`range_accepted`, added ahead of `mechanic_en_route`) — never a judgment call, and never charged to the driver when the mechanic is the one who backed out. (4) Quality disputes after completion get a payout-holdback window (24–72h) before the mechanic is paid, instead of instant payout, because that's the only real leverage a dispute-resolution process has. (5) A mechanic who cancels mid-repair has nothing to financially claw back (they haven't been paid yet) — the lever is dispatch standing/reliability, not cash, and it only bites on a pattern, never a single rare cancellation. (6) Anti-abuse signals (structured cancel-reason codes, GPS at arrival, range-vs-final-price mismatch, a chat keyword scan for off-platform circumvention, per-user cancellation-rate thresholds) are all cheap and automatic, surfacing only the flagged tail to a human — everything else stays frictionless. (7) Personal-safety threats/conduct between users are explicitly **not** adjudicated by Call Usta (civil/criminal matter, same boundary Uber/Lyft/DoorDash draw) — support only mediates transactional disputes (price/cancellation/quality), never conduct.

> **Scope amendment (Sep 7):** two real gaps surfaced from a client conversation that read as unrelated small talk at first — how towing actually works, and what a fleet driver's spending authority actually means — turned out to require a genuine redesign, not a footnote. Full detail, rationale, and edge cases: `docs/callusta-complete-job-workflow.md` (now the authoritative job-lifecycle reference, superseding `docs/callusta-workflow-blueprint.md` for anything it covers — that file stays as the historical node-graph record). In one paragraph: (1) **Fleet approval is real now, not a `fleetApprovalThreshold` dollar cutoff** — every request from a fleet-sponsored driver, any size, at any of three gates (the range, the firm repair price, a tow's firm price), is approved by the fleet manager *before* the corresponding step proceeds, not reviewed after the fact — a "let service start, review the bill later" alternative was considered and explicitly rejected. (2) **Towing is a first-class role**, not a mechanic side-task — Towing Company joins Driver/Mechanic as a real signup/dispatch role, with its own priority-then-fallback matching against towing-capable mechanics, and a driver can now request "tow only" or "tow + repair" directly instead of towing only ever being discovered mid-repair. Tow and repair are always separately priced — never one combined quote. (3) **A tow's aftermath is automatic** — once a `tow_and_repair` job's tow leg completes, the actual repair spins up as a new, linked job and re-enters normal dispatch, without the driver manually re-requesting. (4) **Fleet-manager no-response has a real, non-blocking answer** — no visible countdown on the manager's side; a silent 15-minute clock on the driver's side surfaces a "notify again" button (never a popup that could trap someone stranded roadside) once it lapses, which is meant to alert the manager more loudly than the ambient first notification. See ADR-11.

## 6. System Architecture

**Pattern: modular monolith, not microservices.** One deployable backend, organized as strictly-bounded internal modules (Dispatch, Jobs, Payments-orchestration, Chat, Notifications), each behind a clean interface. Heavy or risky subsystems are delegated to managed third-party services rather than built in-house. This gives:
- No premature distributed-systems tax (network hops, N deployments, N monitoring dashboards) that a small/solo team can't operate.
- A straight-line path to real scale: the app tier is stateless (any instance answers any request), so scale-out is "add instances behind a load balancer" regardless of module count.
- A straight-line path to extraction: if one module (e.g. Dispatch) becomes a genuine bottleneck at real scale, it's already isolated behind an interface and can be pulled into its own service *without* touching the rest of the system.

```mermaid
graph TB
    subgraph Clients
        DA["Driver App<br/>(React Native + Expo)"]
        MA["Mechanic App<br/>(React Native + Expo)"]
    end

    subgraph Backend["Call Usta Backend — modular monolith"]
        API["API layer (Node/TS)"]
        DISP["Dispatch module<br/>(matching, radius search)"]
        JOBS["Jobs module<br/>(lifecycle, quotes)"]
        PAY["Payments module<br/>(Stripe orchestration)"]
        CHAT["Chat module"]
        NOTIF["Notifications module"]
        API --> DISP
        API --> JOBS
        API --> PAY
        API --> CHAT
        API --> NOTIF
    end

    subgraph Managed["Managed third-party services — we don't operate these"]
        MAPS["Google Maps Platform<br/>(geocoding, routing, live map)"]
        STRIPE["Stripe Connect<br/>(payments, payouts, tax docs)"]
        FIRE["Firebase<br/>(Auth, Firestore, Realtime DB, Storage)"]
        PUSH["Expo Push Notifications"]
        TWILIO["Twilio<br/>(masked calling — V2)"]
    end

    DA <--> API
    MA <--> API
    DISP --> MAPS
    PAY --> STRIPE
    API --> FIRE
    NOTIF --> PUSH
    CHAT -.V2.-> TWILIO
```

### 6a. Workflow Blueprint

The full job lifecycle — signup through dispatch, on-site mobile-or-shop assessment, quote approval (including the fleet-threshold fork), repair, and payment settlement — is drawn as a node graph (control-flow wires, branch nodes, loop-backs for retry/renegotiate) at [`Call Usta Workflow Blueprint`](https://claude.ai/code/artifact/afcda181-4a3f-4e33-a603-533be995d170). It is the source of truth for the branches added in the Aug 29 scope amendment above; §7's data model and ADR-6/7 below are its written form.

**Backend recommendation: Firebase** (Auth, Firestore for structured data, Realtime Database or Firestore listeners for live location, Storage for photos, Cloud Functions for the API layer itself). Reasoning: fastest path to a real MVP for a small team, native realtime support fits the live-tracking requirement directly, and it removes "run and patch a database server" from the list of things you're responsible for — consistent with the buy-vs-build principle elsewhere in this doc. This is swappable later (see §8, ADR-1) without touching the app layer, because the app talks to a repository interface, not directly to Firebase SDKs.

## 7. Core Data Model (V1 entities)

- **User** — role (driver/mechanic/**towing_company**, per ADR-11), profile, verification status. Driver adds `employmentType` (owner-operator / company-driver) at signup; company-driver selects `fleetInfo` (fleet/carrier name, MC/DOT #) — a declaration, not a fleet account (§5 deferral still holds).
- **MechanicProfile** — services offered, service radius, certifications, availability toggle, working hours, mobile-capable flag, **`offersTowing` flag (ADR-11)**.
- **TowingCompanyProfile** (new, ADR-11) — service area radius, vehicle types, fleet size, pricing basis, availability toggle. Mirrors MechanicProfile's shape, not the same table — ASE cert/years-experience/specialty don't apply to a towing company.
- **Vehicle** — driver's truck (make/model, for future failure-prediction use in V2+, not analyzed in V1).
- **Job** — driver, mechanic **or towing company** (nullable until matched), category, `description` (free text), location, status, `photos[]`, `videos[]`, `blockingTraffic` flag, `repairLocation` (`mobile` | `shop`, set after on-site assessment), `towDetails` (nullable, set when `repairLocation = shop`), timestamps per status change. Per ADR-10: status now includes a `range_proposed`/`range_accepted` pair ahead of dispatch, plus `cancelledBy`, `cancelReasonCode`, `priceRange{min,max}`+`rangeComment`, an `arrivedAt` GPS snapshot, and a `relatedJobId`/`warrantyExpiresAt` pair for post-completion disputes — full detail in `docs/callusta-pricing-cancellation-dispute-policy.md` §10. Per ADR-11: `mobility` (`moves`/`immobile`) and `requestType` (`repair`/`tow_only`/`tow_and_repair`) captured at creation; `range_pending_fleet_approval`/`tow_pending_fleet_approval` statuses plus per-gate approved-by/decided-at columns and a `fleetPendingSince`/`fleetEscalatedAt` pair for the no-response escalation flow; `relatedJobId` is now also how a completed tow's auto-created follow-up repair job links back.
- **Quote** — job, price, mechanic notes, accepted/declined (per ADR-10, the on-site price is firm — no negotiation; the `negotiating` status/`counterOffer` field are deprecated, not removed).
- **Invoice** — job, line items (labor, parts, tow if any, platform fee), total, generated on completion, `fleetCopy` flag if fleet-sponsored.
- **Payment** — `method` (`card` | `comcheck_efs` | `fleet_direct_bill`), Stripe payment intent/transfer references (card + ComCheck paths) or fleet invoice reference (direct-bill path), status.
- **Review** — job, rating, comment, author role.
- **ChatMessage** — job, sender, text, timestamp.

## 8. Key Technical Decisions

**ADR-1: Modular monolith over microservices for V1/V2.**
*Context:* team is one person with no ops capacity for distributed systems.
*Decision:* single deployable, strict internal module boundaries, extraction-ready.
*Consequences:* faster to build and debug now; if a specific module becomes a real bottleneck at scale, extract just that module — not a rewrite.

**ADR-2: React Native + Expo for the mobile client.**
*Context:* zero prior native iOS/Android experience; existing TypeScript/React background; both platforms needed from one codebase and one skillset.
*Decision:* Expo-managed React Native, TypeScript.
*Consequences:* one codebase, fast iteration via Expo Go, easy camera/GPS/push access without native code; ejecting to bare workflow remains possible later if a feature ever needs it.

**ADR-3: Stripe Connect for payments.**
*Context:* two-sided marketplace, US-based, money must flow driver → platform → mechanic, with mechanic tax reporting required by the spec.
*Decision:* Stripe Connect (not plain Stripe).
*Consequences:* handles mechanic payee KYC, payout splitting, and 1099 generation out of the box — directly satisfies three separate spec requirements (secure payments, mechanic payouts, tax reports) with one vendor integration.

**ADR-4: Interface-boundary data access — demo and MVP share one codebase.**
*Context:* the demo must not be throwaway work; it has to become the real V1 app, not get rebuilt.
*Decision:* every external dependency (jobs data, auth, payments) sits behind a TypeScript interface. The demo build implements those interfaces with local scripted fixtures; the MVP build implements the same interfaces against real Firebase/Stripe/Maps calls.
*Consequences:* screens, navigation, and business logic never get rewritten going from demo → MVP — only the implementation behind each interface changes.

**ADR-5: Simple nearest-available-mechanic matching for V1, not an optimization engine.**
*Context:* Uber-scale dispatch optimization is unnecessary complexity for a single-metro pilot with limited mechanic supply.
*Decision:* radius + category filter, broadcast to nearest N available mechanics, first-accept wins.
*Consequences:* trivial to reason about and demo; revisit only if metro-scale volume data shows it's actually a bottleneck.

**ADR-6: ComCheck/EFS as a payment method alongside Stripe.**
*Context:* Comdata ComCheck and EFS/TCheck drafts, not a personal card, are the instrument most carriers actually hand drivers for on-road expenses — the driver reads a code to the shop, which calls it in to verify before treating the job as paid. A payments design that only supports Stripe silently excludes a large share of real drivers.
*Decision:* `Payment.method` supports `comcheck_efs` as a first-class option alongside `card`; V1 demo mocks the code-verification step (per ADR-4 — scripted, not a real Comdata/EFS API integration).
*Consequences:* the mechanic-facing quote/completion flow needs a "verify code" step, not just "charge succeeded"; a real Comdata/EFS/TCheck integration is a post-award task, not a V1 build item.

**ADR-7: Mechanic-driven mobile-vs-shop routing, and fleet net-terms billing as a payment path.**
*Context:* Two real-world facts the client's spec didn't spell out: (a) whether a truck gets fixed roadside or towed to a shop is the mechanic's field call after on-site assessment, not a driver-facing question; (b) a company driver (most of the market) has no spending authority — the fleet's back office pays, often on net terms, with no money moving through the driver's hands at all.
*Decision:* add a `Job.repairLocation` branch set by the mechanic after assessment (forks into a tow sub-flow when `shop`), and add `fleet_direct_bill` as a third `Payment.method` — no in-app charge; Call Usta invoices the fleet and floats the mechanic's payout until that invoice clears.
*Consequences:* the Payments module owns a real liability (fronting mechanic payouts against fleet receivables) that plain Stripe Connect doesn't model — flagged here so it isn't discovered late; not a V1 engineering task beyond making the data model honest about it.

> Note: ADR-8 and ADR-9 (Supabase over Firebase; one shared Supabase project for both clients) are referenced in `docs/callusta-technical-blueprint.md` and in `0002_mobile_schema.sql`'s comments, but were never transcribed into this document as formal entries — a pre-existing documentation gap, flagged here rather than silently backfilled with wording no one signed off on.

**ADR-10: Fixed on-site pricing, status-gated cancellation billing, and reputation (not cash) as the mechanic-side accountability lever.**
*Context:* Call Usta's fee is a percentage of the job, which creates a question the original workflow never answered: what's owed, and by whom, if either side cancels mid-repair, or if a completed repair turns out wrong? Two real-world constraints shape the answer: (a) Call Usta isn't a mechanic and shouldn't be estimating prices any more than it should be AI-diagnosing issues (§5's existing exclusion); (b) money only ever flows *toward* the mechanic, and only after completion, so there's no mechanic-side money to hold at cancellation time the way there is on the driver side.
*Decision:* pricing becomes two accept gates, both driver/fleet-manager-approved: a mechanic-disclosed range with a reasoning comment at job-accept, then a firm, itemized, non-negotiable price on-site after assessment (retiring the Sep 1 renegotiate loop — a firm price removes any mid-job leverage). Cancellation billing is read directly off which `job_status` gate was last accepted, never inferred. Post-completion disputes get a payout-holdback window before the mechanic is paid, instead of an instant payout. Mechanic-side accountability for cancellations runs on dispatch standing/reliability score, not cash, since there's nothing to claw back. Personal-safety/conduct issues between users are explicitly out of scope for Call Usta to adjudicate — civil/criminal matter, referred out, not mediated. Full detail, schema plan, and the anti-abuse signal set: `docs/callusta-pricing-cancellation-dispute-policy.md`.
*Consequences:* two new `job_status` values and several new nullable columns on `jobs`/`payments`/`mechanic_profiles`/`chat_messages`/`support_tickets` (documented, not yet migrated — see that doc's §10); the Sep 1 renegotiate UI (`quotes.status = 'negotiating'`, counter-offer) is superseded by product policy but left in the schema/enum rather than torn out, since nothing production depends on removing it yet. Every field this adds is also the labeled dataset a future Call Usta pricing/ops model would need (§11 of that doc) — captured for that reason from the start, without building any AI now.

**ADR-11: Fleet approval as a real, DB-enforced gate; Towing Company as a first-class role; tow/repair auto-continuation; silent-timeout escalation.**
*Context:* Two things the original spec never answered, surfaced by a client conversation (Sep 7): what a fleet driver's spending authority actually means in the app (previously a `fleetApprovalThreshold` dollar cutoff, auto-approved below it), and who provides a tow (previously a hardcoded fixture partner/fee, discovered only mid-repair). A "let service start, fleet manager reviews the bill after" design — convenient because the existing 24–72h payout-hold window (ADR-10) would have doubled as that review window for free — was proposed and explicitly rejected: the client's position is that fleet approval gates whether a truck gets serviced *at all*, not just its cost.
*Decision:* (1) Every fleet-sponsored request, any size, is approved by the fleet manager *before* the corresponding step, at whichever of three real gates applies (range/firm-price/tow-price) — no threshold. (2) Enforced at the database level, not just app routing: a first pass relying only on client-side routing was confirmed live to be bypassable (a driver could write `status='accepted'` to their own row), so a Postgres trigger now blocks any non-fleet-manager from advancing a job out of a pending-fleet status. This is the trigger-guard pattern already established for `prevent_profiles_self_privilege_escalation`/`prevent_mechanic_rating_self_update` (0003), not a service-role Edge Function — no Edge Function tooling exists in this environment yet. (3) Towing Company is a real third role (own signup, dispatch pool), not a mechanic side-task — a mechanic can additionally opt into towing (`offers_towing`); a `tow_and_repair` request tries a towing-capable mechanic first, falls back to the towing-company pool if none accept. Tow and repair are always separately priced. (4) Once a tow leg completes, the repair is auto-created as a new, linked job (`related_job_id`) via a security-definer function, re-entering normal dispatch without the driver re-requesting. (5) A fleet manager's no-response case is resolved with no visible countdown on their side at all — a silent server-side clock, surfaced to the driver as a non-blocking "notify again" prompt (never a popup that could trap someone stranded roadside) once 15 minutes pass, escalating louder than the ambient first notification on the fleet manager's dashboard.
*Consequences:* `jobs` gains `mobility`/`request_type`/`towing_company_id`/`released_to_towing_companies`/`related_job_id`/the range-approved-by/quote-approved-by/tow-approved-by audit columns/`fleet_pending_since`/`fleet_escalated_at`; `job_status` gains `range_pending_fleet_approval` and `tow_pending_fleet_approval` as **distinct** values (an earlier draft reused `fleet_approval_pending` for the tow gate too, which would have silently mispriced cancellation billing — caught in review, not shipped); a new `towing_company_profiles` table and its own RLS, mirroring `mechanic_profiles`. Two real bugs were caught by live-testing this against the actual database rather than trusting the SQL by inspection: an RLS self-referencing-policy recursion between the new mechanic-pool policy and `mechanic_profiles`' own policy, and a three-valued-logic NULL bug in the tow-follow-up function's auth check that let an unrelated user trigger it on someone else's job. Both fixed and re-verified live before being considered done. Full technical detail: `docs/callusta-complete-job-workflow.md`; migrations `0011`–`0018` in `callusta-backoffice/supabase/migrations/`.

**ADR-12: Tow drop-off is real; tow+repair fallback resolves a mechanic and a destination before dispatching a tow.**
*Context:* ADR-11 shipped towing as a first-class role but never actually specified where a tow *goes* — there was no drop-off address anywhere in the schema. Client conversation (Sep 8) closed three items ADR-11 had left open (§23 of the workflow doc) and, in resolving them, surfaced this gap directly.
*Decision:* (1) Payment stays as-is — the existing three-way fork (card/ComCheck/fleet net-terms) already lets any driver, fleet-sponsored or not, choose card; ComCheck's fleet-manager dependency is inherent to ComCheck itself, not a new rule. (2) A tow-only request whose towing-company pool is exhausted falls back to towing-capable mechanics before dead-ending with a message suggesting the driver try a mobile mechanic instead — the app dispatches listed providers, it doesn't perform physical rescue itself. (3) Towing pricing is a fixed price quoted per request (not a signup-time rate card), against a shown pickup→drop-off with a distance/time estimate. (4) Drop-off itself: driver-entered for `tow_only` (nobody else could know where an undiagnosed truck should go); for `tow_and_repair`, derived from whichever mechanic ends up assigned — a new `shop_address`/`shop_lat`/`shop_lng` on `mechanic_profiles`. (5) The `tow_and_repair` priority-2 fallback (no towing-capable mechanic accepts) is redesigned: instead of towing first and auto-creating a repair job after (ADR-11's original shape, which never said where that tow would go), a shop-based mechanic now gives a sight-unseen remote price range from the submitted photos/video/description first (reusing the existing range gate, ADR-10), *then* a tow job is auto-created to that mechanic's shop, and only once delivered does a real on-site assessment confirm or revise that range before the firm-price gate locks anything in. (6) Same-day second pass: a purely mobile mechanic (no shop) who discovers *on-site* that a truck needs a shop reuses this exact same sight-unseen machinery — the job converts in place (not a new one) and carries the on-site mechanic's real findings forward instead of a cold sight-unseen guess; that mechanic is paid a flat travel fee plus a small diagnostic-handoff percentage, both landing as visible line items on the driver's bill, not deducted from the shop mechanic who actually completes the repair.
*Consequences:* `vehicles` (existing since the original schema, never wired to anything) is now written at driver signup. `mechanic_profiles` gains `shop_address`/`shop_lat`/`shop_lng` (nullable — blank for a purely mobile mechanic). `jobs` gains `dropoff_address`/`dropoff_lat`/`dropoff_lng`/`released_to_towing_mechanics`/`handoff_mechanic_id`/`handoff_notes`, and a new `awaiting_tow_for_repair` status value. A new RLS policy lets a shop-based mechanic read the sight-unseen fallback pool without the usual radius filter, since this mechanic never travels to the truck; the towing-company pool policy is narrowed to `tow_only` only, since a towing company no longer receives a `tow_and_repair` job directly post-redesign. One edge case flagged in this ADR's first pass — a purely mobile mechanic (no shop) who discovers on-site that a truck needs a shop has no destination of their own — was resolved and built the same day (migration 0022, `release_to_shop_handoff`): it reuses this same sight-unseen machinery, carrying the on-site mechanic's real findings forward instead of a cold guess, with a travel fee + diagnostic-handoff cut landing on the driver's bill. Full detail: `docs/callusta-complete-job-workflow.md` §7/§23.

## 9. Non-Functional Requirements

- **Scalability:** stateless API layer behind a load balancer; database scaling (indexing, read replicas, caching) handled independently of module count — see ADR-1.
- **Safety/compliance:** mechanic identity verification and insurance-verification badge are V1 (trust signal, low engineering cost); full background-check integration can follow in V2 once a vendor is selected.
- **Privacy:** phone numbers stay masked once Twilio calling ships (V2); V1 chat avoids exposing raw contact info by design.

## 10. Demo Plan

**Environment:**
- Project source and all dev work: WSL2 (`/home/abdulrhman/projects/Call Usta/`), same as the rest of the project portfolio. Node/npm already set up there.
- Android Studio + AVD itself: installed and run on native Windows (it's a GUI app with hardware-accelerated emulation; doesn't belong inside WSL2).
- Bridging WSL2 (dev server) to both devices: `npx expo start --tunnel` — routes through a public relay, so the Windows-hosted Android emulator and the physical iPhone (via Expo Go, scan the QR) both connect to the same running session without any WSL2↔Windows network configuration. Edit once, both devices hot-reload.
- Android: Android Studio + AVD (Pixel profile, latest API w/ Google Play), connected via the tunnel URL or by pressing `a` in the same terminal.
- iOS: physical iPhone running the Expo Go app, connected via QR code — a real running app, no simulator/Mac required.
- Real map via `react-native-maps` — running through Expo Go, Android uses Expo's own bundled Google Maps testing key (no key setup needed for the demo itself; a real key is only needed once this becomes a standalone/EAS build post-award), iOS uses Apple's native Maps for free. Fixture coordinates are real points on I-75 near Forsyth, GA.
- All job/user data is local scripted fixtures (per ADR-4) — no live backend dependency during the pitch, so nothing can fail from a flaky network mid-demo.
- Mechanic side is a full mirrored loop, not just a lookalike screen: job request → Accept → live tracking-to-driver (own map, own status stepper the mechanic advances themselves: On the way → Arrived → Repairing → Completed) → completion screen showing the payout after Call Usta's service fee.

**Scripted flow (driver side):**
1. One-tap emergency request, GPS auto-fills.
2. Live map shows 2-3 nearby mechanics with ETA.
3. Quote arrives, driver accepts.
4. Status progresses through the full lifecycle with push-style in-app notifications.
5. Chat exchange, then payment, then invoice.
6. Rate the mechanic.

**Edge cases to script deliberately** (this is what separates the demo from a generic walkthrough):
- No mechanic available within radius → graceful fallback messaging.
- Mechanic declines after accepting → re-dispatch to next nearest.
- Driver negotiates the quoted price before accepting.
- Mechanic arrival delay → ETA countdown updates, arrival notification.

## 10a. Current Build Status (as of Sep 1, 2026)

The demo app is real and running, not a mockup — `callusta-app/` (Expo SDK 54, React Native 0.81.5, TypeScript). Full screen inventory:

- **Onboarding:** `Welcome` (role select: Driver / Mechanic, **language strip**) → `Auth` (Log In / Sign Up tabs, mock — any input accepted; Sign Up adds driver's-license upload + **employment type (Owner-Operator / Company Driver), with fleet/carrier name + MC/DOT # captured when Company Driver is picked (ADR-7)** for drivers, or certification upload + years of experience + services-offered chips + **service radius chips (15/25/50/75 mi) + mobile-capable? chips** for mechanics, via the real device photo picker).
- **Driver flow:** `Home` (one-tap request, category chips **that expand into an optional, real-terminology subcategory picker**, GPS location, **collapsible "Add details": free-text description, photo attach, video attach, and a "truck blocking traffic" safety toggle — all of it now real request state, not discarded on submit**, **gear icon → Settings**) → `Matching` (real map, nearby mechanics **re-sorted toward the picked category's specialty, real haversine-based ETA**, **cancel via CancelSheet**) → `Quote` (itemized $185 breakdown **with the driver's actual reported issue, not a fixed string**, **Accept / Negotiate (counter-offer → mechanic accepts ≥85% or counters at the midpoint, loops back to the same quote) / Decline via CancelSheet**) → **`FleetApproval`** (company driver, quote over `fleetApprovalThreshold` only — simulated wait, then "Continue to Repair"; skipped otherwise) → `Tracking` (real map with the mechanic's pin animating toward the driver, live-counting ETA, status stepper, **cancel-job link — previously had none**) → `Chat` (real text input, live translation-toggle demo) → `Payment` (**three-way method fork: Card/Stripe, ComCheck-EFS code entry with mock verification, or Bill My Fleet net-terms — defaults to the fleet rail for a company driver, per ADR-7**) → `Invoice` (digital signature box, real PDF receipt generation + native share sheet via `expo-print`/`expo-sharing` — **receipt and invoice both reflect the actual accepted price, actual payment method, and actual reported issue, not a static quote** —, star rating, favorite toggle, fleet-back-office-copy note when the fleet rail was actually used).
- **Mechanic flow:** `MechanicDashboard` (availability toggle, **service radius + mobile-capable shown under the profile header**, earnings stats, payments list with fee split shown, "simulate incoming job", **gear icon → Settings**) → `MechanicJob` (countdown timer, **shows the driver's actual reported issue + attachment thumbnails + real haversine distance**, Accept/Decline → **on-site assessment stage → Mobile-or-Shop branch (ADR-7) → tow-arrangement stage when Shop is chosen (tow partner + fee, added as its own quote line) →** quote form) → `MechanicTracking` (own map, own status stepper the mechanic advances themselves, completion screen with payout after Call Usta's fee) → back to `MechanicDashboard`.
- **Edge cases:** `EdgeNoMechanic`, `EdgeDeclined`, `EdgeFleetDeclined` (fleet back office declines the quote — job cancelled, driver notified, nothing charged) — reachable via the on-device demo menu (small "⋯" button, bottom-right of every screen) since they don't occur naturally against fixture data.
- **New:** `Settings` (language picker across all 6 languages, notification toggle stub, log out) for both roles. **`RepairHistory`** (driver-side, reached via a clock icon on Home or Settings → Account) — total repairs/total spent stat row + a list of past jobs (mechanic, issue, date, payment method, star rating given), closing the "mechanic has one, driver doesn't" gap noted below.

**Localization:** `src/i18n/` — a hand-rolled dictionary + React Context (`I18nProvider`/`useI18n`), no package, to keep everything running inside Expo Go without a native-module rebuild. Six languages: English, Spanish, Punjabi, Arabic, Russian, Ukrainian (chosen from actual US trucking-workforce demographics, not arbitrarily — see Sep 1 pt.2 scope amendment above). Every language file is typed against English's exact shape, so a missing key is a compile error, not a silent English fallback found live during the pitch. Arabic gets RTL text alignment and row-mirroring; full icon-mirroring RTL polish is not done (noted honestly, doesn't block the pitch). `src/i18n/pa.ts` (Punjabi) is flagged in-file as lower-confidence — worth a native-speaker check before presenting to a Punjabi-speaking audience specifically.

**Data layer:** `src/data/fixtures.ts` (all scripted content — mechanics, quote, chat, earnings history, real GPS coords near Forsyth GA) behind `src/data/jobsRepository.ts`, a typed interface per ADR-4. Swapping in real Firebase/Stripe/Maps calls later means implementing that same interface — no screen gets rewritten. Mutable, cross-screen bits of job state (same pattern as `driverAccount`): `activeQuote` (an accepted counter-offer carries through Payment/Invoice/receipt), `paymentState` (which rail was actually used), and **`currentRequest`** (what the driver actually picked on Home — category/subcategory/description/attachments/urgency — now read by every downstream screen instead of each showing the same hardcoded issue string). `src/data/issues.ts` holds the real breakdown-category taxonomy and the `describeIssue()` helper that turns ids into the localized "Electrical — dash lights flickering" style summary shown everywhere.

**Feels-real additions:** `src/components/CancelSheet.tsx` (one real cancellation flow — confirm + optional reason, stage-aware — used everywhere a job can be cancelled, replacing three different bare "Cancel request" links); `src/components/Toast.tsx` (push-style in-app banners at real transition points — mechanics found, quote ready, mechanic arrived, payment complete, fleet approved — simulating the V1 push-notifications feature, §4 item 11, which nothing previously made *feel* like a push); `src/lib/geo.ts` (haversine distance + ETA estimate from actual driver/mechanic coordinates, replacing each mechanic's fixed `etaMin`).

**Maps:** `react-native-maps`, real interactive maps in Matching/Tracking/MechanicTracking. No API key needed for the demo — Expo Go supplies its own bundled Google Maps testing key on Android, iOS uses Apple's native Maps free. A real Google Maps Platform key is only needed once this becomes a standalone/EAS build post-award.

**Branding:** custom app icon, Android adaptive icon (foreground/background/monochrome), favicon, and splash image generated programmatically (`scripts/generate_icons.py`, Python + Pillow — a simple bold truck-cab mark on the accent color, replacing Expo's default assets). App display name is "Call Usta".

**Known gaps, honestly listed (none block the pitch):**
- A few decorative taps are still inert by design: the phone-call icon on `Tracking`, tapping a non-top mechanic card on `Matching`. Don't tap them live.
- **Splash screen is real, but Expo Go can't show it.** `expo-splash-screen` is now installed and configured (`app.json` plugin, `assets/splash-icon.png`, `expo-doctor` 18/18) — previously the generated splash asset had no config wiring it up at all, so even a standalone build would've shown a blank default. That part is fixed. But it only takes effect in a standalone/EAS or dev-client build (§10's demo strategy is Expo Go for both platforms) — Expo Go always shows its own generic splash on cold launch, not a per-project custom one, regardless of config. So the branded splash won't appear live during the pitch; it's correctly wired for the first post-award EAS build, not a pitch-day visual. Don't promise it live.
- "Schedule a repair instead" (Home) is intentionally a dead link — V2 per §5.
- Punjabi translations (`src/i18n/pa.ts`) are best-effort, not native-reviewed — check before presenting to a Punjabi-speaking audience.
- Arabic gets RTL text/row direction but not full icon-mirroring — acceptable for a demo, would want a polish pass before a production Arabic-market push.
- The receipt/invoice date (`toLocaleDateString('en-US', …)`) is always formatted in English regardless of active language — cosmetic, not worth fixing for the pitch.

**Dev environment quick-start (to resume tomorrow):**
```
# In a WSL2 "Ubuntu" terminal:
cd /home/abdulrhman/projects/Call Usta/callusta-app
npx expo start --tunnel
```
Scan the QR with Expo Go on the iPhone; press `a` for the Android emulator (Pixel 7 AVD, launched from Android Studio's Device Manager on native Windows — Android Studio itself must be running first). Both devices hot-reload on every file save.

## 11. Go-to-Market Phasing

Launch in a single metro area first, deliberately capped mechanic/driver volume, to validate matching quality and gather real feedback before expanding — same playbook Uber and DoorDash used for their early launches. Expansion criteria and second-metro selection are a V2 planning item, not a V1 build concern.

## 12. Open Items

- [x] iOS demo approach: physical iPhone via Expo Go, tunnel mode. Resolved.
- [x] Dev environment verified end-to-end: `callusta-app` scaffolded (Expo SDK 54, React Native 0.81.5, TypeScript), running from WSL2 via `npx expo start --tunnel`, confirmed live on both the Windows Android emulator and a physical iPhone simultaneously. `expo-doctor` clean (18/18).
- [x] UI wireframes/sketch for the core screens — done, `docs/design/wireframes/callusta-demo-wireframes.html` (10 screens covering the full scripted flow + mechanic view + edge cases).
- [x] Full driver + mechanic flow built and wired (see §10a), including real map, real PDF receipt, mechanic back office, signup document upload, branded icon/splash.
- [ ] Target launch metro (§11) — not a build/demo blocker; placeholder ("TBD, driven by first committed mechanics") is fine for the pitch until a real city is picked.
- [x] Driver-side repair-history screen — built Sep 2 (`RepairHistoryScreen`, §10a).
- [x] Splash image wiring — was never actually configured (no `expo-splash-screen` dep/plugin at all); fixed Sep 2, but only shows in a standalone/EAS build, not live in Expo Go (§10a) — don't expect it on pitch day.
- [ ] Rehearse the full live walkthrough end-to-end, including when to reach for the demo menu for the edge cases — not a build task, but still needed before presenting.
- [x] Built (Aug 29 amendment, §5/§7/ADR-6/ADR-7) — see §10a:
  - [x] Employment-type field (owner-operator / company-driver) + fleet name/MC# on driver signup.
  - [x] Video attach (alongside existing photo attach) + description field + safety flag on job creation.
  - [x] Mechanic-side "Mobile or Shop?" decision step after on-site assessment, forking into a tow sub-screen.
  - [x] Payment method fork on the Payment screen: Card / ComCheck-EFS code entry / Fleet net-terms.
- [x] Built (Sep 1 amendment) — brought the demo to parity with `docs/callusta-workflow-blueprint.md`/`.html`, see §10a:
  - [x] Negotiate/renegotiate loop on the Quote screen.
  - [x] Fleet approval-threshold branch (`FleetApproval` screen + `EdgeFleetDeclined` edge case).
  - [x] Mechanic signup: service radius + mobile-capable fields, shown on the mechanic dashboard.
  - [x] Accepted price and actual payment method now carry through to Payment/Invoice/the PDF receipt.
- [x] Built (Sep 1 amendment, part 2) — multi-language + "feels real" pass, see §10a:
  - [x] Six-language i18n layer (English, Spanish, Punjabi, Arabic, Russian, Ukrainian), hand-rolled to avoid a native-module Expo Go dependency; RTL for Arabic (text/rows, not full icon-mirroring).
  - [x] Real category → optional subcategory issue picker with researched repair terminology; "Not sure" always available.
  - [x] The driver's actual request (`currentRequest`) now flows through Quote/MechanicJob/MechanicTracking/Payment/receipt instead of a hardcoded issue string.
  - [x] One real cancellation flow (`CancelSheet`) used everywhere a job can be cancelled, including Tracking (previously had none).
  - [x] Push-style toast notifications (`ToastHost`) at real status-change moments.
  - [x] Real haversine-based ETA/distance (`src/lib/geo.ts`) instead of fixed per-mechanic values.
  - [x] `Settings` screens (language, notifications stub, log out) for both roles, reachable via a gear icon.
- [ ] Native-speaker review pass on `src/i18n/pa.ts` (Punjabi) before presenting to a Punjabi-speaking audience — lower translation confidence than the other five languages, flagged in-file.
- [ ] Full RTL icon-mirroring polish for Arabic — not a demo blocker, would matter for a production Arabic-market push.
- [x] Built (Sep 7, ADR-11) — fleet-gating overhaul + Towing Company role, see `docs/callusta-complete-job-workflow.md`:
  - [x] Real fleet-manager approval at all three gates (range/firm-price/tow-price), no dollar threshold, DB-enforced via a trigger (migration 0015) after a client-side-only version was confirmed bypassable live.
  - [x] Towing Company role: signup, dashboard, job screen, own dispatch pool; mechanic `offers_towing` opt-in; priority-then-fallback matching for `tow_and_repair`.
  - [x] Tow-to-repair auto-continuation: a completed tow leg spins up a new, linked repair job automatically (security-definer function, migrations 0016/0017).
  - [x] Fleet-manager no-response escalation: silent server-side timeout, non-blocking "notify again" on the driver's side, urgent visual + audio alert on the fleet dashboard while it's open (migration 0018).
  - [x] Two real bugs caught by live RLS/function testing before shipping: an RLS self-recursion loop, and a NULL-logic auth bypass in the tow-follow-up function.
  - [ ] Not built: real push/SMS/email to a fleet manager who isn't looking at the dashboard (honest, stated limitation, not silently assumed away).
- [x] Built (Sep 8, ADR-12) — real tow drop-off + redesigned tow+repair fallback, see `docs/callusta-complete-job-workflow.md` §7/§23. **Not yet live-tested against the real Supabase project** — unlike item 8/ADR-11, no live-testing pass has happened for this yet; treat as unverified until it has (migrations 0019–0021 especially — new enum value ordering, RLS policy narrowing, and three new/changed functions are exactly the class of thing ADR-11 itself caught real bugs in only by testing live, not by inspection):
  - [x] Driver `vehicles` signup wiring (table existed since 0002, unused until now) — `AuthScreen`.
  - [x] Mechanic `shop_address`/`shop_lat`/`shop_lng` — signup field + a "use my current location" button (`expo-location`, no geocoding service exists or is planned).
  - [x] `jobs.dropoff_address`/`dropoff_lat`/`dropoff_lng`; tow-only asks the driver directly (`HomeScreen`), tow+repair derives it from the assigned mechanic's shop.
  - [x] Tow-only fallback to the towing-capable-mechanic pool, then a dead-end message suggesting a mobile mechanic instead (`MatchingScreen`).
  - [x] Tow+repair priority-2 fallback redesign: a sight-unseen remote range from a shop-based mechanic (reusing the existing range gate) before a tow is dispatched, not after — `create_tow_for_remote_estimate`/`advance_repair_after_tow_delivery` (migration 0021).
  - [x] Pickup→drop-off + distance/time estimate shown to whoever is about to submit a fixed tow price (`TowingJobScreen`, `MechanicJobScreen`'s tow-quote stage).
  - [x] Real bug fixed while touching `create_followup_repair_job` for the dropoff change: the auto-created follow-up repair job used the original breakdown coordinates, not where the truck actually ended up after being towed — and never pre-assigned the continuing mechanic despite §7.3 always having said "this mechanic then ALSO becomes the one who diagnoses and repairs" (existing RLS already supports it, just never populated).
  - [ ] Not built: i18n for this pass's new UI strings (plain English only — the existing 6-locale i18n files are untouched); the towing-company pricing-model UI itself (a fixed-price field already existed; nothing about *how* that number is chosen changed here).
- [x] Built (Sep 8, second pass, migration 0022), **NOT YET LIVE-TESTED** — §7.4's mobile-mechanic-with-no-shop edge case (a purely mobile mechanic discovering on-site that a truck needs a shop they don't have): reuses §7.3's priority-2 sight-unseen machinery directly (`release_to_shop_handoff` converts the repair job to `tow_and_repair`/released in place, carrying the on-site mechanic's real findings instead of a cold sight-unseen guess) rather than a new mechanism. Payout for the original mechanic — a travel fee (reuses ADR-10's existing flat fee, nothing new to define) plus a 1% diagnostic-handoff cut — lands as a visible, itemized line on the driver's bill (`submitQuote()`), not deducted from the shop mechanic's payout. New `jobs.handoff_mechanic_id`/`handoff_notes` columns (the job's own `mechanic_id` moves on to the shop mechanic). The mechanism has no Stripe dependency; the itemization is real within this project's existing mocked-but-itemized pattern — actual charging still waits on Stripe Connect. The line-item labels got real translations in all 6 locales (TypeScript enforces identical dictionary shape); the screen-level narrative copy for this flow is still English-only, like the rest of today's UI strings. Two real bugs caught by code review, both from this migration touching a status transition nothing else in the project had ever reversed: `on_site_assessment` had only ever been written as a side effect of a different decision (the mobile/shop choice), which this branch skips — fixed with an explicit `beginOnSiteAssessment()`; and the driver's own `TrackingScreen` had no handling for a job's status regressing to `requested`, which is exactly what this handoff does — fixed with a detect-and-reroute-to-Matching branch. Full detail: `docs/callusta-complete-job-workflow.md` §7.4.
