# Call Usta — Fleet-Gated Approval & Direct-Tow Workflow

**Prepared:** 2026-09-07
**Status:** drafted from a discussion with the client's own "towing" question, worked through with [Abdulrhman]; not yet confirmed back to the client, not yet built.
**Amends:** `docs/callusta-technical-blueprint.md` §20 (adds a new priority item — see "Where this fits" below) and the Aug 29 scope amendment in `docs/architecture/SAD.md` (the range/quote gates described there as driver-only now get a fleet-manager branch for fleet-sponsored jobs; independent-driver behavior is unchanged throughout this document).
**Scope:** fleet-sponsored jobs only. An independent (owner-operator) driver's flow is **not** touched by anything in this document — they keep approving their own requests exactly as today.

---

## 0. Where this fits in the build

Unblocked — no dependency on Expo/EAS (items 8–9), a verification authority (item 10), or Stripe Connect (item 11). It's a direct extension of already-shipped work (items 1, 3, 5) and a required input into item 11 (payment-rail execution has to respect the approval sequencing below, especially for ComCheck — see §5).

**Proposed renumbering of blueprint §20:** this becomes item 8; Expo Push/EAS Build move to 9–10; verification review moves to 11; Stripe Connect moves to 12. Not applied yet — pending confirmation.

---

## 1. What prompted this

The client raised towing almost as an aside, but it exposed three real, previously-unanswered questions:

1. **Who provides the tow, and how does a driver even get one?** — Today's "tow" is a hardcoded fixture (`towPartner = 'Peach State Towing'`, `towFeeDefault = 95` in `callusta-app/src/data/fixtures.ts`) surfaced only *after* a mechanic has already been dispatched and decided on-site that the repair needs a shop. There was no path to a tow for a truck that's obviously immobile from the start.
2. **Does mobile-vs-shop always require sending a mechanic to look?** — For an obviously-immobile truck (won't start, won't move, accident), making the driver wait for a mechanic to drive out just to confirm what's already known wastes time neither side has.
3. **Fleet spending authority isn't modeled at all.** — Every dollar a fleet driver's job costs comes out of the fleet's account, not the driver's, but nothing in the app today actually gates a fleet driver's requests through their manager. The one place that looked like it did (`FleetApproval` screen) was explicitly built as a **simulated wait**, not a real approval — per the SAD's own Aug 29 note, *"a full fleet manager approval UI stays out of V1."* The range-accept button is unconditionally the driver's, with no fleet check at all.

---

## 2. The new workflow, end to end

```
CREATE REQUEST
  · Driver fills category/description/photos/videos/blocking-traffic flag — unchanged
  · NEW first question: "Can the truck move under its own power?"

  ⇒ YES, it moves  →  REPAIR PATH (§3)
  ⇒ NO, it's stuck  →  DIRECT-TOW PATH (§4)

Both paths converge on: is this driver fleet-sponsored?
  ⇒ Independent driver → self-approves everything, unchanged from today
  ⇒ Fleet driver        → every request, any size, no $ threshold, gets the
                           two fleet-manager gates below (§3/§4 for path-
                           specific detail, §5 for why two gates)
```

### 3. Repair path (truck moves, cause unknown/ambiguous)

Unchanged from today up through dispatch — a mechanical problem that isn't obviously un-drivable still needs a human to look at it; Call Usta doesn't remotely diagnose or estimate (existing SAD exclusion, §5). What's new is who can say yes at each gate.

```
Submit Request → Broadcast to Nearest Mechanics (unchanged, item 4)
→ Mechanic Accepted → Mechanic Discloses Price Range (min–max + reasoning, ADR-10, unchanged)

→ GATE 1 — Range Approval  [NEW: fleet branch]
    Independent driver → driver approves (unchanged)
    Fleet driver        → routed to FLEET MANAGER, not the driver
      ⇒ Approved  → Mechanic En Route → On-Site Assessment (unchanged)
      ⇒ Declined  → Job cancelled, driver notified with the reason (§6)

→ On-Site Assessment → mechanic decides Mobile vs Shop (unchanged, mechanic's call)
→ Shop path forks into tow arrangement (unchanged mechanism, §4.1 for the "who tows" answer)
→ Build Quote (firm price, no negotiation, ADR-10, unchanged)

→ GATE 2 — Firm-Price Approval  [NEW: fleet branch, threshold removed]
    Independent driver → driver approves (unchanged)
    Fleet driver        → routed to FLEET MANAGER, always, no $ threshold
      ⇒ Approved  → Repair Performed → Payment (§5 for rail sequencing)
      ⇒ Declined  → Job cancelled, driver notified with the reason (§6)
```

### 4. Direct-tow path (truck immobile — NEW)

```
Submit Request (mobility = immobile) → Broadcast to Nearest Mechanics
  (same pool, same radius/claim mechanism as repair — see §4.1 for why)

→ Mechanic Accepted → mechanic submits a FIRM tow quote directly
    (partner name/flatbed + fee — no diagnosis stage, no range stage;
    see §4.2 for why this skips Gate 1)

→ GATE — Tow-Price Approval  [NEW]
    Independent driver → driver approves
    Fleet driver        → FLEET MANAGER approves, always, no threshold
      ⇒ Approved  → Transport to Shop → Payment
      ⇒ Declined  → Job cancelled, driver notified with the reason (§6)
```

#### 4.1 Who actually provides the tow?

Still the mechanic/on-duty pool, not a new towing role or company integration. Reusing the existing broadcast/claim infrastructure (item 4, already built) means:
- No new entity, no new signup flow, no new matching logic to build.
- The person who claims a direct-tow request personally arranges it — calls a real-world tow company or uses their own flatbed — the same "Tow Partner or Mechanic's Flatbed" language the workflow doc already had, just now actually meaning something (today it's a hardcoded fixture regardless of path).
- **This is Model A from the earlier towing discussion** (mechanic/dispatcher-arranged, off-platform) — deliberately the smallest change, since Stripe Connect (a prerequisite for Model B/C's separate towing-entity payouts) is still deferred to the end of the build.
- Concretely: the free-text `tow_partner`/`tow_fee` fields already in the schema (migration in item 2/3's work) get filled from a real form instead of a constant.

#### 4.2 Why direct-tow skips the range stage

A repair's price is genuinely uncertain until a mechanic diagnoses it — that's what the range exists for (ADR-10). A tow fee is not diagnostic; it's closer to a lookup (distance, vehicle class, partner's rate). Recommended: skip straight to one firm-price gate instead of range-then-firm. **This is the one part of this document that's my synthesis, not something confirmed in discussion — flagging it as an open question in §7.**

---

## 5. Payment-rail sequencing (why the order matters)

Per ADR-6, ComCheck/EFS is **code-based, not account-based**: the driver reads a code to the shop, which calls it in to verify against **a specific dollar amount**. There is nothing valid to verify until a price is locked. This forces a strict order, regardless of which gate produced the final number:

```
Range approved (if applicable) → repair/tow performed → firm price approved → THEN payment executes
```

Card, ComCheck, and fleet-net-terms all wait for the same firm-price approval — the fork between the three rails (unchanged, existing three-way Payment screen) only happens after that gate clears. This doesn't build Stripe Connect now (still item 11/12) — it just fixes the sequencing so item 11 doesn't have to retrofit a gate onto an already-built charge flow.

---

## 6. Rejection visibility (both gates, both paths)

Whenever a fleet manager declines — range, firm price, or tow price — the driver must see it immediately and clearly, not have the job silently disappear. Concretely: a real notification (reusing the existing `ToastHost` simulation, item "push-style toast notifications" from the Aug 29/Sep 1 work) plus a visible state on whatever screen the driver's sitting on (Matching/Quote-equivalent), carrying the fleet manager's reason if one was given. This is a hard requirement stated directly, not a nice-to-have.

---

## 7. Technical changes required

| Area | Change | Touches |
|---|---|---|
| `JobStatus` enum | Add `range_pending_fleet_approval`, extend `fleet_approval_pending` to also cover the tow-price gate | `callusta-app/src/data/jobsRepository.ts` |
| `cancelled_by` enum | Add `'fleet_manager'` alongside existing `'driver'`\|`'mechanic'`\|`'system'` | same file |
| New job column | `mobility: 'moves' \| 'immobile'`, captured at request creation | new migration |
| New job column | `request_type: 'repair' \| 'tow_direct'` | new migration |
| Approval audit | `range_approved_by`/`quote_approved_by` (fleet manager user id) + timestamps + `fleet_decision_reason` (free text, shown to driver per §6) | new migration |
| `acceptRange`/`declineRange` | Currently unconditionally the driver's call (`MatchingScreen.tsx`) — needs a role/`fleet_id` check routing fleet-sponsored jobs to a fleet-manager action instead | `callusta-app` |
| Quote gate | Remove the `fleetApprovalThreshold` conditional — fires for every fleet job, not just above-threshold ones | `callusta-app`, `docs/architecture/SAD.md` §7 data model |
| Fleet RLS/queue | `0009_fleet_approval_write.sql`'s policy only covers `status in ('quoted', 'fleet_approval_pending')` — needs a matching policy + dashboard queue row for the new range-approval and tow-price statuses | `callusta-backoffice` |
| `MechanicJobScreen` | New first-stage branch for `request_type = 'tow_direct'`: skip assessment/range, go straight to a firm tow-quote form | `callusta-app` |
| Home screen | New "can it move?" question ahead of category picker | `callusta-app` |

---

## 8. Edge cases

- **Fleet manager never responds** — no timeout/escalation behavior decided yet (§9, open question). A stuck truck with an unresponsive manager is a real operational failure mode, not a corner case.
- **Fleet manager approves range, then declines the firm price** — both gates are independent; a range approval never implies the firm price will be approved too. Job cancels at the firm-price gate exactly like any other decline (§3), same rating/cancellation-billing rules as an existing driver decline (per the pricing/dispute doc — nothing owed on either side pre-repair, real cancellation-billing math applies mid-repair).
- **No mechanic accepts a direct-tow request at all** (pool exhausted) — same unresolved gap as the existing "no mechanic available → Call Emergency Tow" bullet in the workflow doc: no screen, no flow, currently just a dead end. Not fixed by this document — still needs its own small answer (likely: show a real emergency-tow phone number/link, no in-app brokering).
- **Independent driver's truck is immobile** — direct-tow path still applies (the mobility fork isn't fleet-specific), just self-approved like everything else for an independent driver.
- **A tow turns out to be unnecessary once the mechanic arrives** (edge case of an edge case: driver *thought* the truck couldn't move, mechanic finds it's mobile after all) — not addressed here; needs a "downgrade to repair" path or just treat it as a new, separate repair request per the existing "new unrelated issue found on-site → separate job" rule (ADR-10). Leaning toward reusing that existing rule rather than inventing a new one — flagged in §9.
- **Range decline vs. firm-price decline notification wording** — both need to be visibly distinct to the driver (a declined range means the mechanic never even got dispatched; a declined firm price means a mechanic already drove out) — the messaging should say which, not just "declined."

---

## 9. Open questions (not settled — need client or your own call before building)

1. Does direct-tow really skip the range stage (§4.2), or should it get the same two-gate range→firm pattern as repair for consistency?
2. What happens if a fleet manager doesn't respond at all — timeout, auto-escalate, auto-decline, or the job just sits?
3. "Truck thought immobile, turns out mobile on arrival" — new downgrade path, or just fold into the existing "separate job" rule?
4. Can a fleet-sponsored driver ever pay personally (card/ComCheck) instead of the fleet rail, or does fleet-sponsorship now *force* fleet-net-terms billing given the manager is approving the exact price anyway? Today's Payment screen still shows all three rails to every driver, fleet-sponsored or not.

---

## 10. Explicitly not in this document

- Stripe Connect itself (charge creation, payout, holdback window) — still item 11/12, deferred to the end of the build per the Sep 5 sequencing decision.
- Verification review loop — unrelated, still item 10.
- Real Comdata/EFS/TCheck API integration — still mocked per ADR-6, this document only fixes *when* in the flow that mock gets invoked.
- A real towing-company marketplace (Model B/C from the earlier discussion) — deliberately not chosen; Model A (§4.1) is the recommendation for V1.
