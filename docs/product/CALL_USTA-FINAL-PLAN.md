# Call Usta + Fleet Insight: Final Product and Delivery Plan

**Date:** 18 October 2026  
**Purpose:** One execution baseline covering what exists, what we will build, the delivery order, and the conditions for launch and expansion.  
**Basis:** The inspected CALL_USTA repository at `adb96d46d9295ec632a8d4a533642ea2608705f7`, the 10 October Turkey master plan, its supervisor amendments, and `CALL_USTA-REVIEW-AND-PLAN.md`.

This document consolidates the prior plans. It replaces the discarded Django prototype direction for future planning. It does not change application code. Existing means present in inspected source; deployed functionality must still be tested. Commercial targets and delivery estimates are planning assumptions.

## 1. What we are building

**A Turkish truck-repair marketplace connected to fleet repair-spend SaaS.** Drivers get help from verified providers. Fleet managers control approval and see where repair money goes. Operators handle verification and exceptions.

The first buyer is a logistics company with **20–80 trucks**. The initial service area is the **Hadımköy–Istanbul–Gebze–İzmit–Düzce–Bolu–Ankara corridor**.

We will deliver three connected surfaces:

| Product | Users | Launch purpose |
|---|---|---|
| **Call Usta mobile app** | Drivers, owner-operators, mobile ustas, shops and tow firms | Request help, respond to offers, exchange prices, approve work, communicate and record completion |
| **Fleet Insight SaaS** | Fleet managers and designated approvers | Approve repairs, see truck history and spend, review provider performance and reconcile statements |
| **Operator workspace** | Founders and dispatch/verification staff | Verify providers/fleets, monitor unfilled and stalled jobs, handle exceptions and record decisions |

Call Usta and Fleet Insight are the working names for this plan. A final marketing brand can be chosen without changing the build.

## 2. What we have and what remains

The separate repository is `CALL_USTA/` inside this workspace. It is a local clone of the user's existing private fork, with `origin` pointing to that fork and `upstream` pointing to the original repository.

| Component | What exists | What we will do |
|---|---|---|
| Mobile application | Expo/React Native/TypeScript, 22 screen files, navigation, maps and six languages | Keep the structure; add Turkish and replace US currency, units and business fields |
| Web application | Next.js fleet dashboard and authentication | Extend into Fleet Insight and staff-only operations routes |
| Backend | Supabase integration, 24 SQL migrations, RLS and several privilege/status guards | Reproduce in separate Turkey staging; test isolation and add the Turkish schema |
| Accounts | Real email/password signup, login and password reset | Complete onboarding tests, configure production email, add phone OTP and usable HTTPS invite links |
| Jobs | Real request, claim, range, quote, cancellation and status writes | Harden state transitions, remove fixture leakage and make critical multi-step writes atomic |
| Price approvals | Range/firm/tow approval paths and fleet approval guard | Add immutable itemised quotes, secure link approvals, up to three fleet approvers and an optional Gate 1 cap |
| Location | Mechanic location updates and map components | Replace the fixed US driver coordinate with confirmed real GPS/pin input; handle denied or stale location |
| Dispatch | Open job pools with client-side distance filtering | Add server-side geographic eligibility, offer waves, notifications, expiry and fallbacks |
| Towing | Tow-company role, tow-capable mechanic paths and linked repair/tow workflows | Preserve separate prices/approvals and verify each fallback path end to end |
| Communication/media | Real chat/reviews and job media upload wiring | Verify access control, delivery and failure handling; add real job history |
| Fleet reporting | Basic approvals, quote-derived spend, roster, invitations and invoice-table reads | Add truck records, spend views, provider scorecards, variance and monthly statements |
| Verification/operations | Some tables and archived support code | Reuse useful code; deliver manual verification, suspension and a working dispatch board |
| Payments | Demo payment actions; no real charge/payout implementation | Remove misleading paid/settled states for the MVP; build iyzico later when the payment trigger is met |
| AI agents | No implemented runtime agent workflows | Launch intake first; add other workflows after real operational data exists |
| Quality/deployment | Lockfiles, environment examples and a partial historical UI smoke test | Establish a reproducible build, critical automated checks, role-based device/web testing and release monitoring |

We are adapting a substantial foundation. A screen, table or SDK call alone does not make the corresponding feature launch-ready.

## 3. Core workflow and rules

**Repair:** request → eligible provider offer → provider claims and gives a range → Gate 1 approved → provider travels and inspects → firm itemised quote → Gate 2 approved → repair → completion evidence → invoice record.

**Tow:** a separately linked job with a fixed provider quote, its own approval and delivery confirmation. Declining or cancelling one job must not silently change the price or approval of the other.

Rules to enforce in the database/server, with the UI reflecting them:

1. Providers set all prices. Neither the platform nor an AI agent invents a repair price.
2. Only approved, active providers can receive or claim eligible jobs. Suspended providers lose access immediately.
3. First valid claim wins atomically. Duplicate requests and retries must not create conflicting ownership.
4. A provider cannot travel on an unapproved Gate 1. An owner-operator approves their own job; a fleet approver approves a company job.
5. An optional fleet cap may approve Gate 1 when `range maximum + travel fee` is within the cap. **Planning resolution:** range fields represent repair parts/labour excluding the separately listed travel fee. The displayed all-in ceiling is their sum. Compare the firm all-in quote against that same ceiling, so travel is never counted twice.
6. Gate 2 and tow quotes always need human approval. A fleet driver cannot bypass that approval.
7. Firm quotes contain visible parts/labour/travel lines. An accepted quote is immutable. A newly discovered, unrelated fault becomes a separate linked job.
8. A firm all-in price above the approved all-in ceiling requires a written reason. More than 25% above that ceiling follows the operator escalation rule; after desk hours the approver sees the explicit warning and can wait for review. If the ceiling is zero and the firm price is positive, require review rather than dividing by zero.
9. Approval links show a quote on GET and record a decision only on an explicit POST. Tokens are hashed, single-use and expire after two hours; the first valid approver decision wins.
10. Display cancellation obligations from the last approved gate. In Phase 1 any settlement is directly between payer and provider; the app must not imply a platform charge occurred.
11. The Phase 2 cancellation service fee is 10% of the cancellation amount owed, with **no completed-job minimum**. This resolves the contradictory cancellation-table wording in the older master plan.
12. Keep approved, invoiced and paid amounts distinct. A monthly statement summarises provider invoices; it is not automatically one consolidated tax invoice or proof of payment.

The cancellation baseline below adopts the newer master plan's amounts. They are operating-policy proposals for the required review, not a statement of legal entitlement:

| Event | Provider amount recorded as owed |
|---|---|
| Before Gate 1 approval | Zero |
| Gate 1 approved through Gate 2 approved, before work starts | Disclosed travel fee only |
| Repair already started | Travel plus documented parts capped by accepted parts lines, plus 50% of accepted labour |
| Tow approved, before hook-up | 25% of approved tow price, capped at ₺5,000 |
| Tow hooked/in transport | Approved tow price |
| Provider cancels | No automatic payer charge; installed parts or transport already performed go to operator review |

For example, a ₺500 travel-only cancellation has no platform fee in Phase 1. In Phase 2, for a non-subscriber, its proposed fee is ₺50 rather than the ₺650 completed-job minimum. A subscribed fleet has no payer-side job fee.

## 4. Launch scope

### Mobile app

- Turkish-first help request with GPS plus driver confirmation/correction of the map pin.
- Symptoms, mobility, safety flags, truck identity and optional photos/voice notes.
- Provider availability, service area, categories and job offers.
- Repair ranges, firm itemised quotes and separate tow prices.
- Owner/fleet approval status, job progress and chat.
- Completion evidence, real repair history and provider invoice/ETTN attachment.
- Clear direct-payment wording while marketplace payments are absent.

Mechanic and workshop workflows use the existing mechanic account foundation, with mobile/shop capability fields. No separate workshop app is needed for launch.

### Fleet Insight SaaS

- Fleet setup, driver invitations and a truck register linking jobs to trucks.
- Approval queue and mobile-friendly approval links.
- Up to three approvers and optional Gate 1 auto-cap.
- Truck page with repair history, job count, costs and repeated categories.
- Spend by truck, category and provider, clearly labelled by quote/invoice/payment status.
- Provider scorecard showing recorded response/completion and price variance, with small-sample counts visible.
- Basic monthly HTML statement and export.

Capture job event timestamps from launch so later downtime reports have a sound basis. Full downtime analytics and the AI copilot arrive in Phase 2. Driver-level behavioural scoring is outside this baseline.

### Operator workspace

- Staff-only `/ops` routes within the existing web application, with strong staff authentication and server-side role checks.
- Provider document/checklist review, approve/reject/suspend actions and fleet review.
- Dispatch board, provider availability, stalled gates and unfilled-job alerts.
- Job search, related tow/repair records, internal notes and decision history.
- Basic metrics, notification delivery failures and agent runs/costs.

Human support is planned for **08:00–20:00 Monday–Saturday**, covered through a feasible rota. Outside those hours, automated matching continues and the app clearly shows fallback options and human support hours. This is not a promise of a 24/7 staffed desk.

## 5. Commercial baseline

These are the proposed rules to validate before publishing prices:

| Customer/revenue | First release | Later, with marketplace payments |
|---|---|---|
| Fleet Insight subscriber | Per-truck subscription; minimum 10 trucks. Target sales to fleets of 20–80 | Subscription continues; no payer-side per-job service fee |
| Subscription price | Test ₺149 / ₺249 / ₺399 per truck/month excluding KDV; target at least ₺249, then choose from buyer evidence | Revisit using retention and cost evidence |
| Any non-subscribing owner-operator or fleet | Free app; pays provider directly; no platform job fee | Proposed 10% completed-job fee, minimum ₺650 and maximum ₺5,000 |
| Provider | No platform commission while settlement is direct | Proposed 5% commission, with a six-month founding-provider waiver |
| Towing | Separate provider price, no included towing | Same separate-job approach |

**Planning resolution:** all non-subscribing fleets use the free-app path, including fleets of 6–9 trucks. This closes the gap in the older pricing table. Fleets below ten trucks can choose the ten-truck subscription minimum. This is a recommended baseline, not a claim that buyers have accepted it.

Provider invoices remain provider invoices. Platform subscription and later service/commission invoicing must follow the accountant-reviewed operating model.

The lean baseline uses founders for operations and avoids fixed hiring or a 24/7 desk before revenue supports them. The old simulation's cash forecasts are not a funding commitment; its scripts were unavailable for reproduction. Set an explicit cash budget before hiring or contracting.

## 6. Delivery order and exit criteria

### Phase 0 — Prove demand and prepare the foundation

**Window:** six weeks from the agreed start. Use the existing plan's November–mid-December 2026 window only if work actually starts then.

Founder/commercial work:

- [ ] Complete 20 buyer interviews, including at least eight fleets and at least five fleets with 20+ trucks.
- [ ] Compare like-for-like provider quotes and test the repair-spend-control problem.
- [ ] Recruit at least 15 ustas and three tow firms; at least 10 of the 15 ustas must accept the direct-payment model.
- [ ] Run 10 jobs manually through the two gates using WhatsApp/forms/a sheet.
- [ ] Achieve at least six completions and median Gate 1 response below 15 minutes.
- [ ] Obtain at least two fleet LOIs at ₺249+ per truck/month, or four at ₺149, all from fleets of 20+ trucks. If only the low-price gate passes, review the cost model before committing the full build.
- [ ] Meet the master plan's pain thresholds: at least 50% paid a breakdown themselves, at least 40% received no kasko help, and comparable quotes show at least a 2x spread.
- [ ] Obtain the written legal/accounting review already required by the master plan: fee structure, applicable registrations, provider documents, location/data processing and invoicing responsibilities.
- [ ] Assign the founder roles for fleet sales, provider recruitment and the desk; agree the cash budget.

Preparatory engineering is capped at **two developer-weeks** before those commercial gates pass:

- [ ] Establish separate Turkey staging and verify the 24 baseline migrations there.
- [ ] Reproduce mobile/web builds and record current failures and runtime dependencies.
- [ ] Begin Turkish strings and correct driver GPS/pin capture.

**Exit:** commercial, supplier, pain, legal and funding gates pass. If they fail, change the offer/buyer and retest before extending the build. If suppliers require platform-held payments, revise the MVP scope rather than silently promising payouts.

### Phase 1 — Build and pilot the records-first product

The master plan estimates **10–14 developer-weeks** for this build. Re-estimate after the baseline and first complete job flow. App-store approval, vendor onboarding and the controlled pilot are external timing dependencies, not guaranteed by that estimate.

Deliver in this dependency order:

| Milestone | Work | Evidence required to finish |
|---|---|---|
| **1. Reliable Turkish foundation** | Turkish/TRY/km fields, real driver pin, phone/email flows, HTTPS driver invites, truck linkage, replace history/earnings/payment demo states | A new fleet, invited driver and provider complete onboarding; request uses the confirmed Turkish location; no fixture money is shown as real |
| **2. Trusted price and approval workflow** | Itemised quotes, immutable acceptance, multi-approvers/caps, approval links, audit trail, enforced transitions | Independent and fleet repair paths complete; Gate 2 cannot auto-approve; expired/reused links and concurrent decisions behave correctly |
| **3. Verified providers and reliable dispatch** | Provider review, geographic eligibility, server-run waves, notifications, claim expiry, tow fallbacks, ops board | Only eligible providers get offers; simultaneous claims produce one winner; unfilled requests escalate even when clients are closed |
| **4. Fleet Insight MVP** | Truck cards/history, spend and variance views, provider scorecards, invoice/ETTN records, statement/export | Every number can be traced to fleet-owned jobs and records; another fleet cannot access it; quotes are distinguishable from invoices and payments |
| **5. Intake assistant** | Turkish voice/text extraction, limited follow-ups, job draft, confirmation, operator safety flags and run logs | Evaluation on 50 Turkish voice notes; driver must confirm; uncertain/safety cases reach a person; provider selection and prices remain outside the agent |
| **6. Controlled pilot and release** | Cross-role web/device tests, monitoring, backups/restore check, operational rehearsal and store preparation | Pilot jobs complete from request to invoice record; no unresolved critical access, approval, claim, location or data-integrity failures |

The proposed migration groups 0025–0032 cover settings, itemised quotes, gates/approvers, approval tokens, notifications, verification, geo-dispatch and Turkish fleet views/retention/agent logs. Reconcile names against the actual staging schema before applying; leave the existing 24 migrations as history.

A first-time build is done only when its failure paths also work: denied GPS, lost connection, duplicate submission, provider cancellation, no provider, expired approval and a tow linked to a repair. Critical financial/status changes need transaction-level checks, not only UI tests.

Launch service targets, measured over the pilot and early operating cohort:

- Range received within 20 minutes for at least 80% of desk-hours requests.
- Median request-to-range and fleet approval each at or below ten minutes.
- At least 55% request-to-completion.
- At least 80% of firm prices within the disclosed comparable range.
- Invoice/ETTN records on at least 90% of completed jobs.

The master plan's later adoption target is eight paying fleets and roughly 400 trucks; this is a commercial objective, not a software release prerequisite or sales forecast.

### Phase 2 — Payments, deeper SaaS and supporting agents

Open a payment implementation workstream when **any** of these occurs: suppliers reject the direct-payment model; volume reaches at least 100 jobs/month; or fleets request platform-managed provider payments. These triggers start design/vendor validation; they do not mean the old invoice design can automatically deliver one consolidated tax invoice.

- [ ] Validate the actual iyzico marketplace model, provider onboarding, authorisation/capture, settlement timing, refunds and fee economics in its sandbox.
- [ ] Implement server-owned billing, integer-kuruş ledger, signed/idempotent webhooks and reconciled payouts.
- [ ] Add the approved fee rules, cancellation calculation, disputes and workmanship/warranty handling.
- [ ] Activate commission/service fees only when real settlement and invoices work.
- [ ] Add full downtime reporting, digests/copilot and invoice/onboarding/follow-up assistants once sufficient real data is present.
- [ ] Add an audit trail and volume-appropriate abuse/rate controls; expand reliability scoring only when the sample supports it.

Baseline tenant isolation, input validation and protected-endpoint abuse controls belong in Phase 1; deferring an advanced rate-limit engine must not leave sensitive public endpoints unprotected.

Start with roughly 100 completed jobs as the data-readiness checkpoint for historical quote explanations and richer agents. Each workflow still needs its own quality evaluation; a job count alone does not prove it is useful.

### Phase 3 — Expand a proven service

- [ ] Add the second corridor only after the first sustains at least 80% fill rate over four consecutive weeks; this measurement window is a planning choice added here.
- [ ] Add a staffed 24/7 desk only when two consecutive months of revenue cover its cost, night requests are at least 15% of demand and automated night fill is at least 60%.
- [ ] Hire when recurring revenue covers the current operation plus the added role.
- [ ] Separate the operator app when staff scale makes it useful; do not create a third codebase at launch.
- [ ] Consider mechanic diagnosis, opted-in parts sourcing and monitored shop outreach after the core operation is dependable.
- [ ] Expand Turkey first; evaluate MENA/international routes after local retention and economics are demonstrated.

## 7. Agent rollout

| Stage | Agent/workflow | Output and human control |
|---|---|---|
| **Phase 1** | **Yol Asistanı intake** — app and task-specific WhatsApp | Structured draft from text/voice; at most two follow-ups; driver confirms summary and pin; safety flags to ops |
| **Phase 2** | **Fleet copilot + Monday digest** — Fleet Insight | Read-only answers and summaries from fixed fleet views; manager makes decisions |
| **Phase 2** | **Quote explanation** — approval page | Explains computed variance and available comparisons; no generated quote or automatic approval |
| **Phase 2** | **Invoice reader** — uploads/ops | Extracts total, VKN, date and ETTN; operator resolves mismatches |
| **Phase 2** | **Onboarding extractor** — provider signup/ops | Prefills document fields/checklist; operator verifies and approves |
| **Phase 2** | **Post-job follow-up** — WhatsApp/ops | Classifies whether the fault is fixed; drafts a warranty case for operator confirmation |
| **Phase 3** | **Diagnosis helper** — mechanic app | Likely causes/checklist; mechanic decides; no price-setting |
| **Phase 3** | **Shop outreach** — ops | Monitored job-specific calls; provider still claims in the app |
| **Phase 3** | **Parts sourcing** — mechanic workflow | Supplier availability and price summaries; mechanic chooses and buys |
| **Phase 3** | **Fraud summaries** — ops | Explains rule-generated clusters; operator investigates |
| **Phase 3** | **Repeat-fault hints** — SaaS digest | Highlights truck patterns; fleet manager decides what to inspect |

Dispatch, reminders, first-claim selection, price arithmetic, expiry and approval enforcement are deterministic software, not AI agents. Phase 1 approval summaries use a SQL view and Turkish template.

Agents use bounded tools with server-side credentials, tenant-scoped data, schema-validated output, cost caps and run logs. No agent sets prices, approves gates, assigns jobs or moves money. Manual text intake remains available if the agent or transcription service fails.

## 8. Architecture and delivery ownership

Keep **Expo mobile + Next.js web + Supabase/Postgres**, with PostGIS for location filtering and privileged integrations behind server functions. Start staff routes in the same web application. Use an outbox and retry-safe notification/integration jobs; avoid adding a general agent framework or a separate API service without a demonstrated need.

| Responsibility | Accountable role |
|---|---|
| Fleet discovery, LOIs, subscription offer, onboarding and retention | Founder/commercial lead |
| Provider recruitment, verification, desk coverage and pilot jobs | Founder/operations lead |
| Staging, app/web/database delivery, tests and releases | Technical lead; the founder may hold this role |
| Operating model, privacy/registrations and invoice responsibilities | Founders with qualified lawyer/accountant input |

These are roles to assign, not additional hires assumed by the plan. One person can cover more than one role if the actual workload and rota permit it.

## 9. What happens first

1. Use this document as the working product baseline and the reviewed commit as the source baseline.
2. Start fleet interviews, provider recruitment and direct-payment testing.
3. Reproduce both builds and the 24 migrations in Turkey staging within the preparatory engineering allowance.
4. Fix the driver coordinate, begin Turkish strings and record all remaining fixture use.
5. Complete the validation gates, then deliver the six Phase 1 milestones in order.

Before a real rollout, verify deployed migrations and runtime behavior. This finalized plan is grounded in a source review; it does not claim that the current apps, vendor integrations, legal arrangements or commercial assumptions have already passed launch checks.
