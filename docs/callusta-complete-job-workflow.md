# Call Usta — Complete Job Workflow: The Definitive Reference

**Prepared:** 2026-09-07 (revised same day — towing became a first-class role, not a mechanic side-task; see §7). **Revised again 2026-09-08** — §7's Sep 7 design is now built (migrations 0011–0018) and this doc's status markers are corrected to match; three long-open §23 questions plus a gap found while resolving them (no real tow drop-off existed anywhere) are settled and redesigned into §7.2/§7.3/§7.6 (migrations 0019–0021). **Second pass, same day** — §7.4's remaining open edge case (a mobile mechanic with no shop of their own discovering on-site that a truck needs one) is resolved and built too (migration 0022), reusing §7.3's priority-2 machinery directly.
**Purpose:** one document that walks the *entire* job lifecycle — onboarding through payout — start to finish, with the full technical view (data model, status enum, RLS, screens, repository methods) and the reasoning ("why") behind every branch, in one place. Nothing here is invented; it consolidates and reconciles `docs/architecture/SAD.md` (ADRs), `docs/callusta-workflow-blueprint.md` (the original node graph), `docs/callusta-technical-blueprint.md` (build status), `docs/callusta-pricing-cancellation-dispute-policy.md` (ADR-10), and the Sep 7 fleet-approval/towing discussion into a single walk-through. Those documents remain the historical record of *how* each decision was reached; this one is *what the workflow actually is*, right now, including the parts not built yet.

**Status legend** (same convention as the technical blueprint): ✅ Live · 🚧 Partial · ⬜ Planned/not built.

**Scope note (stale as of Sep 8, left for history):** at first draft, everything under "fleet driver" and all of §7 (towing) was not built yet. Both are now live — see §13.4/13.5 and §7's own per-subsection technical-status lines for what's actually built vs. still open today.

---

## 0. Roles

| Role | Surface | Notes |
|---|---|---|
| **Independent (owner-operator) driver** | `callusta-app` | Approves own requests, always |
| **Fleet (company) driver** | `callusta-app` | Every request routes to their fleet manager, no dollar threshold (§13) |
| **Mechanic** | `callusta-app` | Optionally also offers towing (`offers_towing` flag, §7) |
| **Towing Company** (NEW) | `callusta-app` | Own role, own sign-in, own dispatch pool — tows only, never repairs (§7) |
| **Fleet Manager** | `callusta-backoffice` `/fleet` | Approves/declines their fleet's drivers' requests |
| **Support/Admin** | `callusta-backoffice` `/support` | Mediates disputes, reviews verification (⬜ not built) |

---

## 1. Onboarding

```
App Opened → Select Role
  ⇒ Driver → Sign Up (name/phone, driver's license photo, employment type,
      NEW (Sep 8): truck make/model/year/plate)
      → Employment Type = Company Driver?
          ⇒ Yes → Link Fleet/Carrier (fleet name, MC/DOT #) → Driver Account Created
          ⇒ No (owner-operator) → Driver Account Created
  ⇒ Mechanic → Sign Up (name/phone, categories offered, service radius,
      ASE/trade cert photo, years experience, mobile-capable?,
      "Do you also offer towing?",
      NEW (Sep 8): shop address — required if not purely mobile, optional
      otherwise; see §7.3/§7.6)
      → Mechanic Account Created — joins on-duty dispatch pool
  ⇒ Towing Company → Sign Up (company name/phone, service area,
      fleet size/vehicle types, pricing basis)
      → Towing Company Account Created — joins the tow dispatch pool
```

**Technical status:** ✅ Real Supabase Auth signup/login for driver/mechanic/towing-company (Sep 7, migrations 0011/0014). `profiles.employment_type`/`declared_fleet_name`/`declared_fleet_mc_dot`, `mechanic_profiles`/`towing_company_profiles` row creation, `offers_towing` — all real.

**NEW this revision (Sep 8):** truck make/model/year/plate — the `vehicles` table has existed since the original schema (0002) with exactly these columns, but nothing ever wrote to it; driver signup wires it up for real now (needed so a towing company knows what it's picking up, §7.6). Mechanic `shop_address`/`shop_lat`/`shop_lng` (new columns, §7.3/§19) — the tow-drop-off destination for a towing-capable or shop-based mechanic; blank for a purely mobile mechanic who never gets towed a truck.

**Pre-existing gaps, unchanged:** fleet declaration isn't linked to a real `fleets` row yet (needs admin action, by design). License/cert photos aren't uploaded/reviewed — deliberately deferred to the end of the build.

---

## 2. Request creation

```
Home/Dashboard → Tap: Request Repair → Create Job Request
  · GPS location — auto
  · "Can the truck move under its own power?"
      ⇒ Yes, it moves → normal REPAIR PATH (§3–§6, §9)
      ⇒ No, it's stuck → follow-up: "Tow only, or tow + repair?"
          ⇒ Tow only      → also asks for a DROP-OFF address here
              (driver picks it — nobody else in the system knows where an
              immobile, un-diagnosed truck should go) → TOW-ONLY PATH (§7.2)
          ⇒ Tow + repair  → no drop-off asked here — it's derived from
              whichever mechanic ends up assigned (§7.3) → TOW-AND-REPAIR
              PATH (§7.3)
  · Problem category — chips, expand to a real-terminology subcategory picker
    (skipped entirely for tow-only — there's nothing to diagnose)
  · Description / photos / videos / blocking-traffic flag — unchanged
→ Submit Request → Job: requested
```

**Why the mobility fork, and now the tow-only/tow+repair follow-up:** an obviously-immobile truck shouldn't wait for a mechanic to drive out just to confirm what's already known (§2's original reasoning, unchanged). The added follow-up exists because "immobile" doesn't automatically mean "needs a mechanic" — a driver might just want the truck moved to their own preferred shop with no Call Usta-arranged repair at all. Splitting these lets a pure transport need route straight to a towing company instead of dragging a mechanic into a job that was never going to need one.

**Technical status:** ✅ Mobility question and tow-only/tow+repair follow-up live since Sep 7 (`HomeScreen`). ✅ Drop-off address capture for tow-only also live (Sep 8, `HomeScreen` — blocks submission until filled in), not yet live-tested against the real Supabase project (ADR-12).

---

## 3. Dispatch & matching (repair path, unchanged)

```
Submit Request → Broadcast to Nearest Mechanics (radius + category match,
  fed by the on-duty mechanic pool from §1)
→ Mechanic Accepted?
    ⇒ Yes → Mechanic Discloses Price Range (§4)
    ⇒ No — retry ≤3× ↩ loops back, wider pool retried
        ⇒ retries exhausted → No Mechanic Available (dead end)
            · Expand Radius
            · Call Emergency Tow — ⬜ still just a bullet point, no real
              flow behind it (unresolved gap, see §23)
```

*(Unchanged from before this revision — this section covers the "truck moves, cause ambiguous" case only. Towing's own dispatch logic is §7.)*

---

## 4. Pricing Gate 1 — the range (unchanged)

```
Mechanic Discloses Price Range
  · Range (min–max) + reasoning comment — never a platform estimate

→ Who approves the range?
    Independent driver → driver approves directly
    Fleet driver (NEW)  → FLEET MANAGER approves, always, no $ threshold
        ⇒ Approved → Mechanic En Route (§5)
        ⇒ Declined → Job cancelled, driver notified with the reason (§13.3)
```

**Why:** see §13 for the full fleet-gating rationale. Range-gate mechanics unchanged from the earlier revision.

**Technical status:** ✅ Range gate (migration 0007) and the fleet-manager branch (migration 0011, §13.4) both live — `acceptRange()`/`declineRange()` correctly route to fleet approval for a fleet-sponsored driver.

---

## 5. En route & on-site assessment (unchanged)

```
Mechanic En Route (live ETA countdown) → On-Site Assessment
  · Visual Inspection · Diagnostic Fault-Code Scan
→ Repairable On-Site? (mechanic's read after arriving, not asked up front)
```

**Why this is the mechanic's call:** real dispatch coordinators triage in the field — safety of the work site, equipment needs, mobile-territory vs. shop-territory faults. Not reliably capturable at request time, which is exactly why §2's mobility fork only short-circuits the *obviously*-immobile case and leaves this untouched otherwise.

**Technical status:** ✅ Live — `jobs.repair_location`/`status` written for real.

---

## 6. Mobile-vs-shop branch, discovered on-site (unchanged from before this revision)

```
⇒ Yes — Mobile → Build Quote — Mobile (§9)
⇒ No — Needs Shop → this now reuses the SAME towing dispatch machinery as
    §7 (the mechanic didn't know upfront, but the truck needs a tow now
    that they're on scene) → Transport to Shop → Shop Diagnostic + Build
    Quote (§9) — as its own new job (§7.4), same as a driver-initiated
    tow+repair would be
```

**What changed here in this revision:** previously (pre-towing-role), "needs shop" meant the *same* mechanic arranged a fake fixture tow and continued straight into their own shop quote. Now that towing is a real dispatched role, a mechanic discovering on-site that a truck needs a shop **kicks off the same tow-dispatch flow as §7.3** rather than hand-waving a tow — see §7.4 for exactly how a mechanic-discovered tow differs from a driver-requested one.

---

## 7. Towing — first-class role, not a mechanic side-task

This whole section is new/rewritten this revision. Towing is a real dispatched service with its own role, own pool, and its own priority/fallback matching — not something a mechanic informally arranges off-platform.

### 7.1 The two entry points into towing

| Entry point | Trigger | Section |
|---|---|---|
| **Driver-requested** | Driver picks "tow only" or "tow + repair" at request creation (§2), because the truck was immobile from the start | §7.2 / §7.3 |
| **Mechanic-discovered** | Mechanic already on-site for a repair decides the truck needs a shop (§6) | §7.4 |

### 7.2 Tow-only path

```
Submit Request (request_type = tow_only, pickup = GPS auto, DROP-OFF =
  driver-entered address, §2) → Broadcast to Towing Companies FIRST
  (confirmed decision: tow-only stays a dedicated towing-company pool
  first, keeps a mechanic's time free for repair work, which is the
  scarcer resource)

→ Towing Company Accepts? Sees pickup A → drop-off B with a distance/
  time estimate (§7.6), submits a FIRM tow price in response (fixed,
  no range — a tow fee is a lookup, not a diagnosis)
    ⇒ Yes → tow price → approval (below) → Transport → Payment (§11)
       → Job Closed. Nothing else happens after transport — this job
       is done, no repair implied or expected.
    ⇒ No one available / retries exhausted →
       FALLBACK (NEW, Sep 8): broadcast the SAME request to
       towing-capable mechanics (`offers_towing = true`), same pool
       §7.3 uses for its own priority-1 — same pickup/drop-off/estimate,
       same firm-price mechanic, same approval step
           ⇒ A towing-capable mechanic accepts → firm tow price →
              approval → Transport → Payment → Job Closed. This
              mechanic does NOT continue into a repair — the driver
              asked for a tow only; nothing about that changes just
              because a mechanic happened to fill the towing-company
              pool's gap.
           ⇒ Still no one → DEAD END (resolved, Sep 8): driver sees
              "No towing available right now." with a suggestion to
              try requesting a mobile mechanic instead, who may be
              able to get the truck moving on its own without a tow.
              That's the full extent of it — the app has no physical-
              rescue capability beyond dispatching a listed provider;
              it does not send anyone itself.

→ Who approves a tow price, at either pool?
    Independent driver → driver approves
    Fleet driver → FLEET MANAGER approves, always, no threshold
        ⇒ Approved → Transport → Payment (§11) → Job Closed
        ⇒ Declined → Job cancelled, driver notified (§13.3)
```

### 7.3 Tow + repair path

```
Submit Request (request_type = tow_and_repair, pickup = GPS auto,
  NO drop-off asked yet — it's derived below) → Broadcast, PRIORITY 1:
  Mechanics where mechanic_profiles.offers_towing = true AND
  shop_address is set, within radius

→ Towing-capable Mechanic Accepted?
    ⇒ Yes → drop-off is set to THIS mechanic's shop_address (§7.6) →
       submits a FIRM tow price (same as §7.2) → fleet/driver approval
       → Transport → this mechanic then ALSO becomes the one who
       diagnoses and repairs at their own shop — but as a SEPARATE
       job/quote (§7.5), not a combined price. One dispatch, two
       priced services.
    ⇒ No one available / no one accepts, retries exhausted →
       PRIORITY 2 (fallback, REDESIGNED Sep 8 — see below)
```

**Priority-2 fallback — remote estimate first, then tow, NOT tow-then-figure-it-out:**

The original (Sep 7) design towed the truck first and only afterward auto-created a repair job — but that leaves a real question unanswered: towed to *where*? A towing company or driver can't invent a shop address. The Sep 8 answer inverts the order — get a shop and a price *before* anything moves, since the tow needs a real destination anyway:

```
PRIORITY 2 → Broadcast the repair side FIRST, sight-unseen, to
  shop-based mechanics (mechanic_profiles.shop_address IS NOT NULL) —
  NOT radius-limited the normal way, since this mechanic never travels
  to the truck; the truck travels to them
    → A mechanic reviews the submitted photos/video/description and
      discloses a price RANGE (§4's existing gate, reused as-is — this
      is a remote, sight-unseen range, not a new mechanism)
    → Range approved (driver, or fleet manager per §13, same as always)
    → SYSTEM AUTO-CREATES a tow job (request_type = tow_only, linked via
      related_job_id, §7.5): pickup = the original job's location,
      drop-off = the now-assigned mechanic's shop_address → normal
      §7.2 tow dispatch (towing-company pool, then its own
      towing-capable-mechanic fallback) → Transport
    → Once delivered, the ORIGINAL repair job resumes at
      on-site-assessment (§5) with the SAME mechanic who gave the
      remote range — **preliminary, not final**: this mechanic can
      still revise the range once they actually see the truck, same as
      any other on-site assessment, before the firm-price gate (§9)
      locks anything in. Sight-unseen was good enough to pick a
      destination and a ballpark — it was never treated as good enough
      to be the final number.
```

**Why mechanic-with-towing gets first priority over the remote-estimate fallback:** a single dispatch that can both move the truck and fix it is simpler and faster for the driver than two separate dispatches (a remote quote, then a tow, then an in-person reassessment) — reserve the fallback for when no towing-capable mechanic is available, same "nearest available, no optimization engine" philosophy as the existing mechanic matching (ADR-5).

**Why the fallback resolves a mechanic+destination before dispatching a tow, instead of towing first and figuring out the repair after:** a tow needs a real drop-off address the moment it's dispatched — inventing one (or leaving it blank) was the actual gap in the original design. Getting a sight-unseen range first costs nothing (no travel yet) and gives the tow a genuine destination plus the driver an early ballpark, at the cost of that estimate needing on-site confirmation once the truck arrives — an acceptable tradeoff since it was never going to be firm until then anyway (§4/§9 unchanged).

### 7.4 Mechanic-discovered tow (from §6)

**Design (mechanic has their own shop):** the truck should tow straight to the on-site mechanic's own `shop_address` — dispatch same as §7.2's tow-only pool (towing companies first, then towing-capable mechanics), no remote-estimate step needed, since real diagnostic work already happened in person. Once towed, the *same* mechanic continues into the shop quote (§6) — this is the one case where "same job continues" rather than "new job," because a mechanic has already been engaged and has already done real diagnostic work a fresh dispatch would throw away.

**Correction:** an earlier pass of this document (Sep 8) claimed this was already wired in code once `shop_address` existed as real data. That was wrong — `MechanicJobScreen`'s "needs shop" branch for a mechanic who *does* have a shop (`chooseLocation('shop')`/`confirmTow`) still writes the old hardcoded `towPartner`/`towFeeDefault` fixture, unchanged. The destination *data* is real (a mechanic's own `shop_address`); the dispatch *flow* that would actually use it for this specific branch isn't built. Also unresolved if this branch were built as-is: `advance_repair_after_tow_delivery` always lands a job at `on_site_assessment` once delivered — correct for a *new* mechanic who's never seen the truck, wrong here, since this mechanic already assessed and shouldn't be shown that stage again. Real, separate follow-up work, still not built — flagged rather than half-wired a second time.

**No-shop edge case — resolved Sep 8:** a purely mobile mechanic (no `shop_address`) who discovers on-site that a truck needs a shop has no destination of their own. Resolved as a straight reuse of §7.3's priority-2 machinery, not a new mechanism — the job is, at this exact moment, functionally identical to a `tow_and_repair` job whose priority-1 stage just got exhausted:

```
On-site mechanic (no shop_address) determines "needs shop"
  → the ORIGINAL repair job converts in place: request_type → 'tow_and_repair',
    released_to_towing_companies → true (same meaning as always: "priority-1
    exhausted, open to the sight-unseen pool"), mechanic_id cleared back to
    null so a shop-based mechanic can claim it
  → the on-site mechanic's actual findings (not just the driver's original
    photos/video/description) are attached to the job before releasing it —
    real information, not a cold guess, for whichever shop-based mechanic
    picks it up (§7.3's existing sight-unseen pool, unchanged: any mechanic
    with shop_address set, not radius-filtered)
  → a shop-based mechanic reviews it and discloses a fresh range for the
    FULL repair (§4's existing gate, same as §7.3's priority-2) → approved
    → create_tow_for_remote_estimate-equivalent auto-dispatches a tow to
    that mechanic's shop (§7.2's pool) → delivered → on-site reassessment,
    preliminary same as always (§23 item 6) → firm price (§9)
```

**Payout for the original on-site mechanic — resolved Sep 8:** they did real, billable work (travel + a correct diagnosis that the shop-mechanic's range is now built on) even though they never completed the repair. Two components, both landing as a visible, itemized line on the **driver's final bill** (not deducted from the shop mechanic's payout, not absorbed into the platform fee — the driver sees exactly what they're paying and why):
- **Travel fee** — the same flat fee ADR-10's cancellation-billing table (§14) already defines for "mechanic traveled and assessed but isn't the one completing the job." Not a new number to define.
- **Diagnostic handoff fee** — a small percentage of the final price (illustrative figure discussed: ~1%) for the on-site findings the shop-mechanic's range was actually built on. New, and specific to this exact handoff — not owed on any other cancellation/reassignment path.

Remembering *which* mechanic did the original on-site work once the job's `mechanic_id` moves on to the shop mechanic needed a new column: `jobs.handoff_mechanic_id` (plus `handoff_notes`, the actual carried-forward findings) — not something `related_job_id` covers, since this stays the *same* job, just reassigned.

**Technical status:** ✅ Built (Sep 8, migration 0022 — `release_to_shop_handoff`), **NOT YET LIVE-TESTED.** The mechanism is real: `MechanicJobScreen`'s "needs shop" branch checks whether the on-site mechanic has their own `shop_address` — if not, a new `handoff_notes` stage collects their findings and calls `release_to_shop_handoff`, converting the job exactly as described above; the shop-based mechanic claiming it through §7.3's existing sight-unseen pool sees those findings displayed alongside the driver's original photos/video/description, distinctly labeled from the cold-guess case. Everything downstream (range gate, auto-tow dispatch, on-site reassessment) is §7.3's priority-2 machinery, completely unchanged. The billing line items are real too, within this project's existing "mocked but itemized" pattern (`submitQuote()` appends a flat travel fee — reusing ADR-10's existing concept — plus a 1% diagnostic-handoff cut, computed off the shop mechanic's own quoted total, to the driver's bill) — actual charging still waits on Stripe Connect like every other amount in this document.

Two real bugs caught by code review before this could even reach live testing, both from the same root cause — this migration touches a status transition nothing else in the project had ever needed to reverse: (1) `jobs.status = 'on_site_assessment'` had only ever been written as a side effect of `setRepairLocation()` (the mobile/shop decision) — the handoff branch never calls that, so `release_to_shop_handoff`'s own required precondition would have failed every time; fixed with a new, explicit `beginOnSiteAssessment()`. (2) `TrackingScreen` (the driver's own screen, already showing a live mechanic and a progress stepper by the time on-site assessment starts) had no handling at all for a job's status regressing to `requested` — exactly what this handoff does — which would have left the driver staring at a stepper reset to step 0 with a stale mechanic name and pin. Fixed: `TrackingScreen` now detects it and routes the driver back to `Matching` with a toast explaining the reassignment.

### 7.5 Tow and repair are always separately priced

Confirmed directly: **never one combined price.** A tow's firm price is quoted and approved on its own (§7.2/§7.3). If a repair follows, it is a **new job**, going through its own diagnosis and its own range→firm-price flow (§4/§9), linked back to the originating tow job via `jobs.related_job_id` (the same column ADR-10 already added for warranty follow-ups — reused here, not a new mechanism). This applies whether the same towing-capable mechanic continues (§7.3's priority-1), a shop-based mechanic picks up the remote-estimate fallback (§7.3's priority-2), or a mobile mechanic's on-site find (§7.4).

### 7.6 What a towing quote-provider sees before pricing (NEW, Sep 8)

Whoever is about to submit a fixed tow price — a towing company or a towing-capable mechanic, at either entry point (§7.2/§7.3) — sees the job card showing **pickup A → drop-off B**, plus a distance and estimated-drive-time figure (haversine-based, same math already driving the mechanic ETA on `Matching`/`Tracking`, migration 0008) computed from those two points. This is what the fixed price is actually priced against — a tow fee is a lookup against a known route, not a diagnosis, so the route has to be known before asking for a number.

**Technical status (§7, all subsections):** ✅ Live (Sep 7, migrations 0011–0018 — see §13.4/13.5 for the fleet-gating half). Towing-company role, `offers_towing` flag, tow-only/tow+repair request split, priority-then-fallback dispatch, and tow-to-repair auto-continuation all exist and are wired end-to-end (`TowingCompanyDashboardScreen`, `TowingJobScreen`, `jobsRepository.ts`). This replaces both the old hardcoded-fixture tow (`towPartner`/`towFeeDefault`) and the "mechanic arranges it informally" model considered earlier.

**✅ Built Sep 8 (ADR-12, migrations 0019–0021), NOT YET LIVE-TESTED:** real drop-off capture and storage (`jobs.dropoff_*`), mechanic `shop_address`/`shop_lat`/`shop_lng` (set via a signup-time GPS capture, no geocoding service), the redesigned priority-2 remote-estimate fallback (§7.3 — `create_tow_for_remote_estimate`/`advance_repair_after_tow_delivery`), the tow-only exhausted-pool fallback to towing-capable mechanics and its dead-end message (§7.2, `MatchingScreen`), §7.6's pickup/drop-off/distance/time display (`TowingJobScreen`, `MechanicJobScreen`'s tow-quote stage), and driver `vehicles` signup wiring. Unlike ADR-11, this hasn't had a live-testing pass against the real Supabase project yet — treat it as unverified until it does; ADR-11 itself only caught its two real bugs (an RLS recursion loop, a NULL-logic auth bypass) that way, not by inspection. §16's provider-accountability extension to towing companies stays separately unbuilt, unrelated to this revision. §7.4's mobile-mechanic-with-no-shop edge case is **also built** now (Sep 8, second pass, migration 0022 — `release_to_shop_handoff`) — see §7.4's own technical-status line for full detail, including two real bugs caught along the way.

---

## 8. *(folded into §7 — retained as a pointer, not a section, since the old fixture-based tow-arrangement content no longer describes the target design)*

---

## 9. Pricing Gate 2 — the firm quote (repair jobs; unchanged from before this revision)

```
Send Quote to Driver

→ Who approves the firm price?
    Independent driver → driver approves directly
    Fleet driver (NEW, threshold REMOVED) → FLEET MANAGER approves,
      always, every size
        ⇒ Approved → Repair Performed (§10)
        ⇒ Declined → Job cancelled, driver notified (§13.3)

→ Driver Accepts Quote? (independent driver's own version — price is
  firm, no negotiation, per ADR-10)
```

**Why the price is firm with no renegotiation (ADR-10):** unchanged — a firm price removes the mechanic's ability to use "pay more or I stop here" as mid-job leverage, safe only because the range gate (§4) already set expectations before travel.

**Why the threshold is removed for fleet drivers:** the fleet manager approves every request regardless of size — confirmed directly, not a default.

**Technical status:** ✅ Quote/accept/decline mechanism real, negotiate path genuinely removed. 🚧 Fleet routing is a stub (`FleetApprovalScreen`, still threshold-shaped).

---

## 10. Repair performed (unchanged)

```
Repair Performed
  · Status: On the way → Arrived → Repairing → Completed
  · A genuinely new, unrelated issue found here does NOT reopen this
    price — separate job, back to §2 (ADR-10)
```

**Technical status:** ✅ Real `jobs.status` writes.

---

## 11. Payment (unchanged mechanism; sequencing constraint unchanged)

```
→ Payment Method?
    ⇒ Card — Stripe
    ⇒ ComCheck / EFS Code (code relayed, mechanic/towing company verifies)
    ⇒ Fleet Net-Terms Bill (no in-app charge)
All three converge → Generate Invoice (§12)
```

**Sequencing constraint, unchanged and now explicitly applying to tow jobs too:** ComCheck/EFS is code-based, verified against a specific dollar amount (ADR-6) — nothing to verify until a price is locked. So for *every* job type (repair, tow-only, tow+repair), the order is always: **gate approved → service performed → payment executes.** A tow job's payment fires after its own firm-price gate (§7.2/§7.3), independently of whatever repair job might follow.

**Resolved Sep 8 (§23 item 1):** a fleet-sponsored driver can already pay personally by card — the existing three-way fork isn't forced into fleet-net-terms billing by the approval gate. ComCheck/EFS specifically still needs the fleet's own code, but that's inherent to ComCheck, not a rule this project imposes.

**Technical status:** 🚧 UI reads real quote totals; no real `payments` row written anywhere yet (no client insert policy, by design). Deferred to the end of the build.

---

## 12. Invoice & closeout (unchanged)

Real PDF generation, sourced from the real accepted quote. A tow-only job gets its own invoice; a tow+repair sequence produces two invoices (one per job), linked via `related_job_id` so the fleet back office / driver's repair history can show them as one incident.

---

## 13. Fleet approval — full picture

### 13.1 The rule

**Independent driver:** self-approves everything, every gate, unchanged.

**Fleet driver:** **every request — repair, tow-only, or tow+repair, any dollar size — is approved by the fleet manager *before* the corresponding step proceeds.** No threshold anywhere. Concretely: two approvals for a repair job (range, then firm price), one for a tow-only job, and — for tow+repair — one for the tow leg plus, once the repair job spins up (same job or auto-continued new one), the normal two more for that repair.

### 13.2 Why "before," not "after the bill"

Considered and rejected: letting service start immediately and having the fleet manager review the bill afterward (conveniently, the existing 24–72h payout-hold window would have doubled as that review window for free). Rejected because the client's actual position is that the fleet manager's approval is about whether a truck gets serviced *at all*, not just what it costs — the tradeoff (a stuck driver waits on a manager's response before help is even dispatched) was raised directly and accepted.

### 13.3 Rejection visibility

Whenever a fleet manager declines — range, firm price, or tow price, at either entry point — the driver must see it immediately and clearly, carrying the manager's reason if one was given. Reuses the existing `ToastHost` mechanism plus a visible state on-screen.

### 13.4 What's built today — ✅ Live (migrations 0011–0017)

All three gates are real now, enforced at two layers, not just the UI:
- **App-level routing:** `fleetGatedStatus()` in `jobsRepository.ts` checks `jobs.fleet_id` at the moment a range is disclosed, a firm price is submitted, or a tow price is submitted, and routes straight to `range_pending_fleet_approval`/`fleet_approval_pending`/`tow_pending_fleet_approval` instead of the independent-driver statuses.
- **Database-level enforcement (migration 0015):** a trigger blocks anyone but a `fleet_manager`/`support_agent`/`admin` from moving a job *out* of one of those three statuses to anything other than `cancelled` — closing a real, confirmed-live bypass where a fleet driver could otherwise just write `status = 'accepted'` to their own row. A driver backing out of their own pending request (cancel) still works; only *advancing* the gate is blocked.
- **`callusta-backoffice`'s fleet dashboard** (`/fleet`) has a real Approve/Decline queue covering all three statuses, no threshold, with a decline-reason field the driver actually sees (§13.3), and each gate's own approved-by/decided-at audit column (`range_approved_by`/`quote_approved_by`/`tow_approved_by` + timestamps).
- **Tow-to-repair auto-continuation (§7.3/§7.5)** is also real: `create_followup_repair_job()` (migrations 0016/0017, security-definer, auth-checked) fires when a mechanic or towing company completes a `tow_and_repair` job's tow leg, creating the linked repair job automatically; the driver's `TrackingScreen` detects it and reconnects into `Matching` for the new job instead of routing to Payment.

### 13.5 Fleet-manager no-response — ✅ Live (migration 0018)

Resolved directly, not left as an open question: **no visible countdown on the fleet manager's side at all** — their dashboard just shows pending requests, same as always. The clock (`jobs.fleet_pending_since`, set the moment a job enters any of the three gates) is silent and server-side only. Once a client-computed threshold passes (`FLEET_PENDING_TIMEOUT_MS`, 15 minutes, same value for all three gates — no per-gate tuning), the **driver's own screen** (`Matching`/`FleetApproval`) shows a message that the fleet manager hasn't responded and offers a **"notify again" button — never a blocking popup**, since someone stranded roadside must never be locked out of their own phone. Tapping it sets `jobs.fleet_escalated_at`, which is meant to be *louder* than the ambient first-time notification, not just another quiet list entry — `callusta-backoffice`'s `/fleet` page shows an urgent visual marker plus elapsed-wait time on the affected card, and a live client-side watcher (`EscalationAlert.tsx`) beeps and banners while the dashboard tab is actually open.

**Honest limitation, not glossed over:** that last part only works while a fleet manager already has `/fleet` open in a browser. There's no real push/SMS/email channel to reach one who isn't looking — Expo Push (item 8/9, still blocked on an account) wouldn't even apply here since the backoffice isn't the Expo app. A driver whose fleet manager is both unresponsive *and* not at their desk still has only "contact them directly" as the real fallback, which is an acceptable release valve for a known employer relationship (not an anonymous marketplace counterparty), but is worth remembering as a gap if that assumption ever stops holding.

---

## 14. Cancellation billing

| Cancelled at | Driver owes | Why |
|---|---|---|
| `requested` / `range_proposed` (repair, range not yet accepted) | Nothing | Nothing committed |
| `range_pending_fleet_approval` (repair) | Nothing | Mechanic hasn't traveled — awaiting a decision, not a commitment |
| `range_accepted` / `mechanic_en_route` | Travel fee | Mechanic committed to travel |
| `on_site_assessment` / `quoted` (firm price not yet accepted) | Travel fee only | No binding price yet |
| `fleet_approval_pending` (repair firm-price gate) | Travel fee only | Mechanic already traveled and assessed |
| `tow_pending_fleet_approval` (NEW — tow gate, either entry point) | **Nothing** | No towing company/mechanic has been dispatched yet — this is a distinct status from the repair firm-price gate precisely so this row can exist (see §19 — the two were briefly conflated in an earlier draft of this document, which would have wrongly billed a travel fee for a tow that never left the yard) |
| `awaiting_tow_for_repair` (NEW, Sep 8, §7.3/§7.4's sight-unseen fallback) | Whatever the linked tow job's own row in this table says | This status only exists once `create_tow_for_remote_estimate` has already dispatched a real tow (§7.3) — nothing new to define here, since the repair mechanic hasn't traveled at all (their range was sight-unseen) and the only real committed cost in flight is the tow itself, already covered by its own status elsewhere in this table. **Identified while auditing this document for completeness, not previously decided with the user** — flagged rather than silently assumed. |
| `accepted`, before work starts | Travel/dispatch fee only | Price locked, no labor/parts/transport committed yet |
| `repairing` / in transport | Prorated off the accepted price | Real committed cost |
| `completed` | Not a cancellation — see §15 | |

**If the service provider (mechanic or towing company) is the one who cancels** — not a legitimate branch like "needs a shop" — the driver owes nothing beyond parts already installed; cost lands on that provider's dispatch standing (§16), not the driver's bill.

**Technical status:** 🚧 Cancellation flow itself is real; ⬜ actual billing-amount calculation per this table isn't built (waits on §11/Stripe); the `tow_pending_fleet_approval` row is new this revision, fixing a real gap found reviewing the prior draft.

---

## 15. Post-completion disputes & payout hold (unchanged)

Payout Hold (24–72h or until rated) → dispute routes to a support ticket with a structured outcome → proportional fee refund → mechanic/towing-company payout via Stripe Connect after the hold clears clean. **Build the hold window into the payout Edge Function from day one.**

**Technical status:** ⬜ None built — no Stripe Connect integration exists yet.

---

## 16. Provider-side accountability (mechanics AND towing companies)

Same reliability-score mechanism as before, now explicitly covering towing companies too, since they're a real dispatched party with the same "nothing to claw back, money only flows after completion" property as mechanics. Escalating, not immediate — a single legitimate cancel costs nothing; only a pattern throttles dispatch eligibility.

**Technical status:** ⬜ Not built.

---

## 17. Anti-fraud / abuse signals (unchanged, extends naturally to towing)

Structured cancel reasons, GPS-at-arrival, range-vs-final-price mismatch, chat keyword scan, per-user cancellation rate — all apply identically whether the dispatched party is a mechanic or a towing company. No new signal needed for towing specifically.

**Technical status:** ⬜ Not built.

---

## 18. Conduct & safety boundary (unchanged)

Not Call Usta's to adjudicate — civil/criminal matter, referred out. Applies equally to a towing company's conduct as to a mechanic's.

---

## 19. Full data model touched by this workflow

| Table | Purpose | New/changed this revision |
|---|---|---|
| `profiles` | Identity, role | `role` enum gains **`towing_company`** (NEW) |
| `vehicles` | Driver's truck (make/model/year/plate) | Table existed since 0002, unused until Sep 8 — driver signup now writes a real row (§1/§7.6) |
| `mechanic_profiles` | Services, radius, cert, availability, rating | + `offers_towing boolean` (live, §1/§7.3), + `reliability_score` (⬜, §16), + `shop_address text`/`shop_lat`/`shop_lng numeric` (NEW, Sep 8, §7.3/§7.4/§7.6 — null for a purely mobile mechanic) |
| `towing_company_profiles` (NEW TABLE) | Service area, fleet/vehicle types, pricing basis, availability, rating, `reliability_score` | Mirrors `mechanic_profiles`' shape but towing-specific fields — not the same table, since ASE cert/years-experience/specialty categories don't apply |
| `jobs` | The core entity | + `mobility` (`moves`\|`immobile`), + `request_type` (`repair`\|`tow_only`\|`tow_and_repair`), + **`range_pending_fleet_approval`** status value, + **`tow_pending_fleet_approval`** status value (NEW, distinct from `fleet_approval_pending` — see §14's fix), + **`awaiting_tow_for_repair`** status value (NEW, Sep 8, migration 0020 — a sight-unseen range accepted but the mechanic isn't traveling, §7.3/§20), + `range_approved_by`/`quote_approved_by`/`tow_approved_by` (fleet manager id) + timestamps, + `fleet_decision_reason`, + `fleet_pending_since`/`fleet_escalated_at` (§13.5's silent-timeout/escalation pair), + `cancelled_by` gains `'fleet_manager'`, + `provider_type` (`mechanic`\|`towing_company`, so a job's assigned party can be either), + `dropoff_address text`/`dropoff_lat`/`dropoff_lng numeric` (NEW, Sep 8, migration 0019 — driver-entered for `tow_only`, copied from the assigned mechanic's `shop_address`/`shop_lat`/`shop_lng` for `tow_and_repair`, §7.2/§7.3/§7.6), + `released_to_towing_mechanics boolean` (NEW, Sep 8, migration 0021 — tow-only's second-stage fallback flag, §7.2/§23 item 2), + `handoff_mechanic_id`/`handoff_notes` (NEW, Sep 8, migration 0022 — §7.4's no-shop handoff: remembers the original on-site mechanic once `mechanic_id` moves on, and carries their real findings forward) — plus everything from ADR-10 already documented (`cancel_reason_code`, `price_range_min/max`, `range_comment`, `range_accepted_at`, `arrived_at`+lat/lng, `related_job_id`, `warranty_expires_at`) |
| `quotes` | Price, line items | Unchanged structurally |
| `payments` | Method, status | + `payout_hold_until`, `payout_released_at` (⬜, §15) |
| `support_tickets` | Ops tickets | + `ticket_category`, `resolution`, `refund_amount` (⬜) |
| `fleets`, `fleet_drivers`, `fleet_invoices`, `verification_reviews`, `reviews`, `chat_messages` | Unchanged | — |

**Why `jobs.provider_type` is needed now:** with towing companies as a real second dispatched-party type, `jobs.mechanic_id` alone can no longer represent every job's assignee — a tow-only or towing-company-fallback job is assigned to a `towing_company_profiles` row, not a `mechanic_profiles` one. Cleanest fix: add `provider_type` alongside a `provider_id` (or keep `mechanic_id` nullable and add a parallel nullable `towing_company_id`, whichever reads cleaner against the existing RLS patterns — a call to make at migration-writing time, not a product decision).

---

## 20. Full job-status enum (consolidated, current + planned)

```
requested
  → range_proposed → range_pending_fleet_approval [NEW, fleet only] → range_accepted
  → mechanic_en_route → on_site_assessment → quoted
    → fleet_approval_pending [existing, no longer threshold-conditional for fleet]
  → accepted → repairing → completed → cancelled

no_mechanic_available   (off the requested/broadcast branch)
```

A `tow_and_repair` (or, per §7.4's Sep 8 resolution, a repair job converted in place) whose range was accepted through the priority-2/§7.4 sight-unseen fallback takes a branch off this same walk (ADR-12, migration 0020): `range_accepted → awaiting_tow_for_repair [NEW, fleet only in the sense that a fleet manager's own range-approval action triggers it too, §13.4] → on_site_assessment`, skipping `mechanic_en_route` entirely — the mechanic never travels, the truck does.

Tow jobs (`request_type = 'tow_only'` or the tow leg of `'tow_and_repair'`) walk:
```
requested → quoted → tow_pending_fleet_approval [NEW, fleet only] → accepted
  → repairing (== "in transport") → completed
```
skipping the range stage entirely (§7.2/§7.3), and using the distinct `tow_pending_fleet_approval` status rather than reusing `fleet_approval_pending` (§14's fix).

Which side is the "original" row and which is spawned depends on which direction the hand-off runs, per ADR-12:
- **Priority-1** (§7.3): the driver's original job **is** the tow leg; once it completes, the repair is a **new, separate `jobs` row** (`create_followup_repair_job`), `related_job_id` pointing back to the tow job, walking the normal repair enum from the top.
- **Priority-2 fallback (§7.3) and the no-shop case (§7.4)**: inverted — the repair job is the persisting, original row (mechanic reassigned via its own `mechanic_id`, not a new job); the **tow** is what's spawned (`create_tow_for_remote_estimate`), `related_job_id` pointing from the tow job back to the repair job it's delivering the truck for.

---

## 21. RLS / security touchpoints

| Gate | Policy needed | Status |
|---|---|---|
| Range accept/decline (independent driver) | Job owner UPDATE from `range_proposed` | ✅ Live |
| Range accept/decline (fleet manager) | `fleet_manager` UPDATE where `status = 'range_pending_fleet_approval'` and `fleet_id = current_fleet_id()` | ✅ Live (0011) |
| Firm-price accept/decline (fleet manager) | `fleet_manager` UPDATE where `status = 'fleet_approval_pending'`, no threshold | ✅ Live (0009 + 0011's threshold removal) |
| Tow-price accept/decline (fleet manager) | `fleet_manager` UPDATE where `status = 'tow_pending_fleet_approval'` | ✅ Live (0011) |
| Towing company: own profile | Owner manages own `towing_company_profiles` row | ✅ Live (0011) |
| Towing company: open tow-job pool | Read `tow_only` jobs, unclaimed, `released_to_towing_companies = true` | ✅ Live (0011, recursion bug fixed in 0012; narrowed to `tow_only` only in 0021 — a towing company no longer sees a `tow_and_repair` job directly, post-redesign, §7.3) |
| Towing company: claim + update assigned job | Same claim-race-safety pattern as mechanic claim (0004's fix) | ✅ Live (0011) |
| Mechanic: sight-unseen remote-quote pool (NEW, Sep 8) | Read `tow_and_repair` jobs whose priority-1 (towing-capable-mechanic) pool is exhausted, where `mechanic_profiles.shop_address IS NOT NULL` — deliberately **not** radius-filtered, since this mechanic never travels to the truck | ✅ Live (0021), not yet live-tested |
| Mechanic: tow-only fallback pool (NEW, Sep 8) | Read `tow_only` jobs where `released_to_towing_mechanics = true` and unclaimed by either provider type, gated on `offers_towing = true` same as priority-1 | ✅ Live (0021), not yet live-tested |
| `payments` writes | No client insert policy — service-role Edge Function only | ✅ Enforced |

---

## 22. Screens touched, by app

**`callusta-app`, Sep 7 (ADR-11):** `Welcome`/role-select (+ Towing Company option), new `TowingCompanySignup`, new `TowingCompanyDashboard` + `TowingJob` screens (mirroring `MechanicDashboard`/`MechanicJob` but simpler — no assessment stage, just accept → firm tow price → transport → complete), `MechanicSignup` (+ "offers towing?" field), `Home` (+ mobility question, + tow-only/tow+repair follow-up), `Matching` (+ fleet-manager branch), `Quote` (+ threshold removed), `FleetApproval` (becomes real, not a timer). Note: `MechanicJob`'s on-site "needs shop" branch did **not** get real tow dispatch in this pass, despite an earlier version of this row claiming otherwise — see §7.4's correction.

**`callusta-app`, Sep 8 (ADR-12, first pass — migrations 0019–0021):** `AuthScreen` (+ driver truck make/model/year/plate, writing the pre-existing but previously-unused `vehicles` table; + mechanic `shop_address` field with a "use my current location" button); `HomeScreen` (+ drop-off address field for tow-only, blocking submission until filled); `MatchingScreen` (+ pool-exhaustion timeout that releases a stale tow job to its fallback on every poll tick; + the tow-only dead-end message); `MechanicJobScreen` (+ the sight-unseen range-disclosure stage and its awaiting-tow-delivery wait state; + the tow-only fallback claim path; + pickup/drop-off/distance display before pricing on the tow-quote stage); `TowingJobScreen` (+ the same pickup/drop-off/distance display); `QuoteScreen` (+ distinguishes "truck is being towed to you" from a bare loading spinner); `MechanicDashboardScreen` (+ a remote-quote/includes-a-tow badge on open-pool cards, + skips radius-filtering the sight-unseen pool).

**`callusta-app`, Sep 8 (ADR-12, second pass — migration 0022):** `MechanicJobScreen` (+ the no-shop handoff notes stage, branching off the existing "needs shop" button; + the on-site mechanic's findings surfaced to whoever claims the sight-unseen pool); `TrackingScreen` (+ detects a job's status regressing to `requested` — exactly what a handoff does — and routes the driver back to `Matching` instead of getting stuck, one of the two real bugs caught building this, §7.4).

**`callusta-backoffice`, Sep 7:** `/fleet` dashboard's Approve/Decline queue extended to cover range-stage and tow-stage statuses, not just the firm-price one.

**`callusta-backoffice`, Sep 8:** `fleet/actions.ts`'s range-approval action also calls `create_tow_for_remote_estimate` when approving a sight-unseen fallback range, so a fleet manager's own approval dispatches the tow the same way an independent driver's `acceptRange()` already does.

---

## 23. Open questions — not settled, need a decision before building

**Resolved since the first draft** (kept here for history, not because they're still open): `jobs.provider_id` shape — settled as parallel nullable FK columns (`mechanic_id`/`towing_company_id`), not a polymorphic pair, migration 0011. Fleet-manager no-response — settled, §13.5.

**Resolved Sep 8:**

1. **Can a fleet-sponsored driver ever pay personally instead of the fleet rail?** Yes — no change needed. The existing three-way Payment screen (card/ComCheck/fleet net-terms, ADR-6/ADR-7) already lets any driver, fleet-sponsored or not, choose card. The fleet-approval gate (§13) governs whether the truck gets serviced at all, not which payment rail settles it afterward — those are separate concerns and the gate was never meant to force fleet-net-terms billing. The one real constraint is ComCheck/EFS specifically: it's the fleet's own credit instrument, so using it always requires a code the fleet manager provides — that's inherent to ComCheck itself, not an app-level rule this project imposes.
2. **No towing company accepts a tow-only request at all (pool exhausted).** Falls back to the towing-capable-mechanic pool (the same one §7.3 uses); if that's also exhausted, the driver sees a dead-end message suggesting they try requesting a mobile mechanic instead — full detail and reasoning in the rewritten §7.2.
3. **Towing company pricing model.** Fixed price, quoted per request (not a rate card at signup) — the towing company sees pickup→drop-off plus a distance/time estimate (§7.6) and responds with one firm number, same shape as the firm-price gate everywhere else in this workflow.

**New this revision, also resolved Sep 8 (surfaced while resolving #2/#3, not from the original list):**

4. **Where does a tow's drop-off come from?** Tow-only: the driver enters it directly at request time (§2) — nobody else in the system could know where an undiagnosed, immobile truck should go. Tow+repair: derived from whichever mechanic ends up assigned — their `shop_address` — never asked of the driver, since for this path the destination is "wherever the repair happens," not a place the driver picks (§7.3/§7.6).
5. **Tow+repair fallback, when no towing-capable mechanic accepts:** get a real mechanic and a real destination *before* dispatching a tow, via a sight-unseen remote price range from a shop-based mechanic (reusing the existing range gate, §4) — rather than the original design's "tow now, figure out the repair after," which never actually specified where the tow would go. Full redesign in §7.3.
6. **Is a sight-unseen remote range ever treated as final?** No — always preliminary. The assigned mechanic can revise it once the truck physically arrives and a real on-site assessment happens (§5), before the firm-price gate (§9) locks anything in.

---

## 24. Where this sits in the build order

**Original Sep 7 planning note, kept for history — since overtaken by events:** this section was written *before* §7/ADR-11 was built, recommending it as "the next priority slot" and warning it would take real, dedicated multi-migration time. Both turned out true — it shipped Sep 7 (migrations 0011–0018) as item 8 in `docs/callusta-technical-blueprint.md` §20, sized closer to item 1 (a whole new onboarded party) than a quick follow-on, exactly as predicted.

**Current state, cross-referencing `docs/callusta-technical-blueprint.md` §20:** items 1–8 done (8 = this section, plus ADR-12's Sep 8 drop-off/fallback/handoff work on top of it — all still awaiting a live-testing pass); 9–10 (Expo Push, EAS Build) remain blocked on an Expo/EAS account — per the user's own repeated framing, "climb the workflow, chunk by chunk," don't jump to these until unblocked, keep finding unblocked adjacent work instead (§16's provider-accountability score is the next such candidate); 11–12 (verification review, Stripe Connect) stay deliberately deferred to the very end. The "gate approved → service performed → payment executes" sequencing (§11) that Stripe Connect will need to respect now covers tow jobs and the sight-unseen fallback too, unchanged in principle from the original note.

---

## 25. Explicitly out of scope for this document

- Stripe Connect itself, verification review loop, real ComCheck/EFS API — unchanged, still deferred.
- Towing-company KYC/insurance verification — presumably needed before a real towing company could be trusted with dispatch, not addressed here; likely folds into the same end-of-build verification work as mechanic/driver docs (§technical-blueprint §16), flagged here so it isn't forgotten.
