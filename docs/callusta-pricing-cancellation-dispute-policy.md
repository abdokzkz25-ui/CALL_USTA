# Call Usta — Pricing, Cancellation & Dispute Policy

**Prepared:** 2026-09-05. **Status legend:** ✅ Live · 🚧 Partial · ⬜ Planned (not built) — same convention as `docs/callusta-technical-blueprint.md`. Everything in this document is currently **⬜ Planned**: it's a policy and schema design, not yet wired into either app. Companion to `docs/architecture/SAD.md` (ADR-10), `docs/callusta-technical-blueprint.md` (§5/§7/§11/§20), and `docs/callusta-workflow-blueprint.md` (the node graph this extends).

**Why this document exists:** Call Usta takes a percentage of every job as revenue while explicitly *not* being the mechanic — that combination (money flows through the platform, but the platform doesn't do the repair) creates real questions the original workflow blueprint didn't answer: what happens if either side cancels mid-repair, what happens if the repair is wrong, and how do you tell a real problem from someone gaming the system — all without turning a roadside-breakdown app into a bureaucracy. This is the answer, and it's written to double as the labeled dataset spec for a future Call Usta pricing/ops model (§11).

---

## 1. Governing principle

Call Usta is a marketplace connecting two independent parties, not the employer of either. Its fee is **commission on successfully coordinating a repair** — matching, dispatching, processing payment, standing behind the transaction — not a toll on gross booking regardless of outcome. Concretely:

- Call Usta does not warrant the quality of a mechanic's work (independent contractor, same posture as Uber/DoorDash/TaskRabbit) — but it still runs dispute mediation, because money flowing through its own rails creates an operational duty even without a legal one, and skipping that is how marketplaces lose trust and generate chargebacks.
- Where the driver is refunded, Call Usta's fee is refunded proportionally too (Stripe Connect application fees already do this automatically on a charge refund) — never keep a commission on a repair the driver didn't actually receive.
- Call Usta does **not** estimate prices itself (§2) — no domain expertise, no accuracy guarantee, same reasoning as the existing AI-cost-estimate exclusion in SAD §5. Every price in the system originates from the mechanic.
- Call Usta does **not** adjudicate personal conduct or safety incidents between users (§9) — that boundary is deliberate, not a gap.

---

## 2. Pricing lifecycle — two accept gates, no renegotiation

Replaces the Sep 1 renegotiate loop (`quotes.status = 'negotiating'`, counter-offer ≥85%-or-midpoint) with a firmer two-stage model:

1. **Range, at job acceptance** — the mechanic, after reviewing the reported issue (category/subcategory/description/photos/videos), discloses a price **range** plus a **comment explaining the range's variables** (e.g. "$150–300 — could be just a fuse, could be the whole harness"). Not a platform estimate; not binding on the exact number. Driver (or fleet manager, if company driver) must **accept the range** before the mechanic travels — this is a real accept gate, not FYI text.
2. **Exact price, on-site** — after physical assessment, the mechanic sets one itemized, binding price: travel/mileage, parts, labor (line items, `quotes.line_items` already supports this shape). **No negotiation** — driver/fleet manager accepts or declines, full stop. This is intentional: it removes the mechanic's ability to use "I'll stop here unless you pay more" as leverage mid-job, because there is no supported mechanism for changing an accepted price.
3. **On-site price is expected to fall within the accepted range.** It's not hard-capped (real diagnosis can go either way), but a final price outside the disclosed range, for the *same* reported issue, is a flaggable mismatch (§8) — not something a human has to judge from scratch each time.

**Genuinely new issue found mid-repair** (not "more of the original problem," an unrelated fault): does not reopen the fixed price. It's a separate job/request, quoted and accepted independently through the same range→accept→exact→accept flow — same mechanic or a different one, driver's choice. This keeps "no more, no less" intact while still letting a mechanic flag something real.

---

## 3. Job status — two new stages

Current `job_status` enum (`0002_mobile_schema.sql`):
```
requested → mechanic_en_route → on_site_assessment → quoted → fleet_approval_pending → accepted → repairing → completed → cancelled
(+ no_mechanic_available, off the requested/broadcast branch)
```

Planned addition — two new values between `requested` and `mechanic_en_route`:
```
requested → range_proposed → range_accepted → mechanic_en_route → on_site_assessment → quoted → fleet_approval_pending → accepted → repairing → completed → cancelled
```
- `range_proposed` — mechanic accepted the job and disclosed a range + comment; awaiting driver/fleet response.
- `range_accepted` — driver/fleet manager said go; mechanic is cleared to travel.

`quoted`/`accepted` (already in the enum) become the exact-price gate from §2 — no schema change needed there, just the business rule (no `negotiating` transition used going forward; see §10 on what to do with that enum value).

Every status transition is timestamped (`jobs.updated_at` today; §10 proposes per-transition timestamps where the billing table below needs them specifically — `range_accepted_at`, `arrived_at`). This status trail is what makes §4 and §8 possible without guesswork: cancellation billing and fraud signals both read off *which gate was last explicitly accepted*, not an inferred state.

---

## 4. Cancellation billing — driven by status, not judgment

Requires a new `cancelled_by` field (`driver` | `mechanic` | `system`) alongside the existing `jobs.cancel_reason`, because fault changes who owes what — a mechanic backing out shouldn't bill the driver.

| Cancelled at status | Driver owes | Why |
|---|---|---|
| `requested` / `range_proposed` (range not yet accepted) | Nothing | Nothing committed by either side |
| `range_accepted` / `mechanic_en_route` | Travel fee | Mechanic has committed to drive out, on the strength of an accepted range |
| `on_site_assessment` / `quoted` (exact price not yet accepted) | Travel fee only | Mechanic present and assessed, but no binding price exists yet — same "not accepted, not owed" logic as the range |
| `fleet_approval_pending` | Travel fee only | Waiting on approval, no work started |
| `accepted`, before `repairing` begins | Travel fee only | Price locked, but no labor/parts committed yet |
| `repairing` | Prorated off the accepted `quotes.line_items` — travel + parts + labor-in-progress, non-returnable parts included | Real committed cost |
| `completed` | Not a cancellation — see §6 (payout hold / dispute) | |

**If `cancelled_by = 'mechanic'`** (mechanic walks off, not a legitimate branch like "needs a shop" or "parts unavailable" — see the reason codes in §8): the driver owes nothing beyond parts already installed. The cost lands on the mechanic's standing (§7), not the driver's bill.

Call Usta's fee on any of the above is its normal percentage of *whatever amount is actually billed* — never the full original quote if only a partial amount was charged.

---

## 5. Mid-repair scope changes

Covered in §2: a genuinely new, unrelated issue discovered mid-repair is a new job, quoted and accepted on its own, never a change to the already-accepted price. There is deliberately no "change order" mechanism that amends a locked price — that mechanism is exactly what would let a firm-price policy get talked back into a negotiation.

---

## 6. Quality disputes — payout holdback, not just a refund policy

Once a job is `completed`, a driver discovering the repair was wrong isn't a cancellation — it needs a different mechanism, because by then the driver has already paid.

- **Hold the mechanic's Stripe Connect payout** for a short window after completion (24–72h, or until the driver rates/confirms) instead of releasing it immediately. This is the mechanism that makes disputes resolvable at all — asking a mechanic to *return* money already paid out is much weaker leverage than simply not releasing it yet.
- **Short implicit warranty**: if the *same* issue recurs within a defined window (e.g. 7 days), the mechanic is expected to return and fix it free, or support mediates a partial refund. Needs `jobs.related_job_id` linking a follow-up job back to the original so support can see the pattern (added in §10).
- **Dispute routing**: `support_tickets` already exists and already supports `subject_type = 'job'` — no new table needed. Add a `resolution` field (§10) so the agent's outcome (full refund / partial refund / mechanic redoes it / no fault) is structured data, not just free-text `notes` — this doubles as labeled training data later (§11).
- Whatever the driver is refunded, Call Usta's fee is refunded proportionally on that same amount (§1).

---

## 7. Mechanic-side accountability — standing, not cash

Money only flows toward the mechanic, and only after completion (and now, after the §6 hold window) — so a mechanic who cancels mid-repair hasn't been paid anything yet. There's nothing to claw back. The lever has to be different from the driver's:

- **A reliability score**, internal (distinct from the public `mechanic_profiles.rating_avg` drivers see), reflecting cancellation/dispute pattern — feeds dispatch priority/eligibility. This is the mechanic-side mirror of the driver's cancellation fee: not cash, but the thing a mechanic actually depends on for income (future job access).
- **Escalating, not immediate**: a single mid-repair cancel with a legitimate reason (`vehicle_needs_shop_not_mobile`, `parts_unavailable`, `safety_concern`, `driver_uncooperative`) costs nothing. Only a rate-based pattern (§8) or a support-confirmed-fault case actually throttles dispatch eligibility — first-time and rare cases stay frictionless, matching the "keep it smooth" requirement.
- No cash bond/deposit requirement at signup — it would add onboarding friction for exactly the supply side Call Usta needs to grow, for a problem the reliability-score lever already addresses more effectively (repeat business is worth more to a mechanic than a small deposit is a deterrent).

---

## 8. Anti-fraud / abuse signals — cheap, automatic, human-reviewed only on the flagged tail

No single signal proves a scam. The goal is to make deception costly and visible, and route only the suspicious tail to `support_tickets` — everything else needs zero human attention.

| Signal | What it catches | Mechanism |
|---|---|---|
| Structured cancel reason code (not free text only) | Lets `fixed_myself`/`no_longer_needed` cancels skip review entirely; routes `mechanic_unresponsive_or_no_show`, `price_disagreement`, or any mid-repair cancel to review automatically | `jobs.cancel_reason_code` enum (§10) |
| GPS at `arrived` event | No-show claims — checkable against whether the mechanic's device actually pinged near the driver's coordinates during the claimed window | `jobs.arrived_at` + `arrived_lat`/`arrived_lng` (§10) |
| Range-vs-final-price mismatch | A price that blows past the disclosed range for the *same* issue, with no new-issue justification | Compare `jobs.price_range_min/max` to the accepted `quotes.total` |
| Chat keyword scan | Off-platform circumvention (driver+mechanic agree to cancel in-app and settle cash/Venmo outside to dodge the fee) | Regex on `chat_messages` for phone numbers, "cash", "venmo", "cashapp", "meet outside the app" — flags the conversation for a support glance when followed by a cancellation, never auto-blocks (too many legitimate false positives) |
| Per-user cancellation/dispute rate, rolling window | Repeat abuse by either a driver or mechanic | Computed on demand from `jobs`/`support_tickets` — no new table until volume ever justifies materializing it |
| Same driver–mechanic pair repeatedly matching and cancelling | The strongest circumvention tell | Same query, grouped by pair |
| Trip fee collected at dispatch, not only at final payment | Makes circumvention cost something even if the repair itself moves off-platform | Ties to §4's billing table — the travel fee is real money already changed hands by the time anyone could "go around" the app |

---

## 9. Conduct & safety — explicitly out of scope for platform adjudication

If a mechanic threatens a driver (or vice versa), that is a civil/criminal matter for police — not something Call Usta investigates, mediates, or resolves as if it were a dispute over price or workmanship. This is a deliberate scope boundary, drawn the same way Uber/Lyft/DoorDash draw it: the platform has no authority or investigative competence to establish what happened in a personal-safety incident.

This splits dispute handling into two tracks, both routed through `support_tickets` but handled differently:
- **Transactional** (pricing, cancellation, workmanship) — support mediates, with a structured outcome (§6).
- **Conduct/safety** — support does **not** adjudicate. Response is limited to: pointing the reporting party to local authorities, and a report mechanism that can lead to account suspension **as a platform-safety action protecting other users**, not as dispute resolution. No fault-finding, no refund tied to the report itself.

Needs a `ticket_category` field (§10) so this split is queryable and support's own workflow enforces it, rather than relying on an agent to remember the boundary case by case.

---

## 10. Schema additions — documentation only, not a migration yet

Written as a plan to turn into a real migration (`0005_pricing_policy.sql` or similar) when the team is ready to build this, matching the existing convention of `0001`–`0004`. Nothing here has been run against the live project.

**`jobs`**
- New `job_status` enum values: `range_proposed`, `range_accepted` (inserted between `requested` and `mechanic_en_route`).
- `cancelled_by` — new enum (`driver` | `mechanic` | `system`), nullable.
- `cancel_reason_code` — new enum (`fixed_myself` | `found_another_mechanic` | `no_longer_needed` | `price_disagreement` | `mechanic_unresponsive_or_no_show` | `safety_concern` | `vehicle_needs_shop_not_mobile` | `parts_unavailable` | `driver_uncooperative` | `personal_emergency` | `other`), nullable. Existing `cancel_reason` text column stays as free-text elaboration alongside it.
- `price_range_min numeric(10,2)`, `price_range_max numeric(10,2)`, `range_comment text` — set when the job enters `range_proposed`.
- `range_accepted_at timestamptz`.
- `arrived_at timestamptz`, `arrived_lat numeric(9,6)`, `arrived_lng numeric(9,6)` — snapshot, not continuous tracking.
- `related_job_id uuid references jobs(id)` — links a warranty follow-up job to the original.
- `warranty_expires_at timestamptz` — set on `completed`.

**`quotes`**
- No schema change — `line_items` jsonb already fits. Convention: each entry carries a `type` of `travel` | `parts` | `labor` | `tow`.
- `status = 'negotiating'` and the `counter_offer` column stay in the enum/table (removing them would be a breaking migration for no real reason since nothing production depends on it yet) but are **deprecated by this policy** — the app should stop exercising that transition going forward (§2).

**`payments`**
- `payout_hold_until timestamptz` — computed on job completion (§6's 24–72h window).
- `payout_released_at timestamptz` — set when the Stripe Connect transfer actually fires, separate from `status`/`stripe_transfer_id` which already exist.

**`mechanic_profiles`**
- `reliability_score numeric(4,1)` (or computed on demand initially — start as a query, materialize only if volume demands it, same reasoning as the rate-based fraud signals in §8).

**`chat_messages`**
- `flagged boolean not null default false`, `flag_reason text` — set by the §8 keyword scan.

**`support_tickets`**
- `ticket_category` — new enum (`pricing` | `cancellation` | `quality` | `conduct_safety` | `other`).
- `resolution` — new enum (`full_refund` | `partial_refund` | `mechanic_redo` | `no_fault` | `not_applicable`), nullable.
- `refund_amount numeric(10,2)`, nullable.

No new tables required anywhere in this document — every mechanism above reuses `jobs`, `quotes`, `payments`, `chat_messages`, `mechanic_profiles`, and `support_tickets`, which already exist.

---

## 11. Data captured now, for a future Call Usta pricing/ops model

No AI is being built here — same reasoning as the existing AI-diagnosis/cost-estimate exclusion in SAD §5: no accuracy guarantee yet, no reason to take on that liability before there's real volume. But every field this policy adds is *also* exactly the labeled dataset such a model would eventually need, so it's worth capturing from day one even while unused operationally:

- **Inputs**: `category`/`subcategory`/`description`, `photos`/`videos` presence, `lat`/`lng` (region), day/time of request, `blocking_traffic` flag.
- **Mechanic's own estimate**: `price_range_min`/`max`, `range_comment` (free text — could itself be a future NLP feature), mechanic's `years_experience`/`certifications`/`rating_avg`/`reliability_score` at the time of the job.
- **Ground truth**: the accepted `quotes.line_items` (itemized travel/parts/labor) and `total` — the real, itemized outcome, not just a headline number.
- **Timing**: duration in each `job_status` stage (`range_proposed`→`range_accepted`→...→`completed`) — travel time, assessment time, repair time.
- **Outcome labels**: `completed` vs `cancelled` (+ `cancelled_by`/`cancel_reason_code`), dispute occurrence + `support_tickets.resolution`, review `rating`.

Capturing this from the first real job onward means that whenever Call Usta decides to build its own price-guidance or ops-optimization model, there's already a clean, structurally consistent history to train on — instead of needing a separate retrofit/backfill effort later. This is a data-retention decision now, not a model-building one.

---

## 12. Parts marketplace — deferred, but now has a second reason

Already listed under V2 in `docs/architecture/SAD.md` §4 ("Parts marketplace integration"). Worth noting the reasoning has grown a second leg: today a mechanic's claimed parts cost (`quotes.line_items`, type `parts`) is an unverifiable number the mechanic types in — a soft price-inflation vector with no corroboration. A platform parts catalog (part shops list real, checkable prices; mechanics source from it) closes that gap directly, on top of the original revenue-diversification rationale. Still not a V1/near-term build item — flagged here so the connection isn't lost by the time it's prioritized.
