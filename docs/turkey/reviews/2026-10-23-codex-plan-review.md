# Codex review — Turkey plans & decisions

- Date: 2026-10-23
- Reviewer: Codex CLI 0.161.0, configured model `gpt-6.1-sol` (model self-reported only as "based on GPT-6")
- Mode: read-only, documents passed inline (the Windows read-only sandbox failed to start: `helper_unknown_error: setup refresh had errors`, so Codex could not open files itself and cites document sections, not code lines)
- Inputs: docs/product/CALL_USTA-FINAL-PLAN.md, docs/product/CALL_USTA-TURKEY-AI-PLAN.md, CALL_USTA_TURKEY_MARKET_RESEARCH_AND_AGENT_TASKS.md + a summary of code facts

---

I’m **Codex, based on GPT-6**; the exact model variant is not exposed here. This is a document-only review using your supplied code facts. No tools used or files modified. Citations use document sections because source lines were not supplied.

**A. Decision verdicts**

| Decision | Verdict | Reason / required change | Risk if wrong |
|---|---|---|---|
| Turkish default + English only | AGREE | Appropriate pilot scope; include server errors, notifications, approval pages and exports. | Mixed-language approvals undermine informed acceptance. |
| TRY as integer kuruş | AGREE | Apply from initial persistence, including quotes and caps; define KDV inclusion and rounding. | 100× conversion errors or inconsistent approved totals. |
| Kilometres | AGREE | Convert underlying calculations and stored unit contracts, not just labels. | Incorrect dispatch radius and travel expectations. |
| Real GPS + draggable pin | AGREE | Persist confirmed pin separately from GPS measurement, with accuracy/time; support manual entry. | Provider travels to the wrong carriageway or stale location. |
| Direct payer → provider; payment integration blocked pending advice | AGREE | Keep job payment assertions distinct from verified settlement; resolve subscription collection separately. | False payment evidence, disputes and an unapproved funds flow. |
| Provider-priced itemised quotes; >25% review | AGREE-WITH-CHANGE | Specify a blocking review state and after-hours rule; a warning alone is insufficient. | Unreviewed price escalation or indefinite stranded jobs. |
| Two approval gates | AGREE-WITH-CHANGE | Gate 1 cap must be explicit, revocable fleet preauthorisation; Gate 2/tow remain human decisions. | Unauthorised travel costs or approval delays that defeat emergency assistance. |
| AI never prices, dispatches or approves | AGREE | Enforce through server permissions and tool exclusions. | Prompt injection or erroneous output creates binding actions. |
| B1 voice intake first | AGREE-WITH-CHANGE | First **AI feature**, after reliable core workflow; sandbox evaluation can precede it. | Better intake feeds an unsafe or nonpersistent operation. |
| Transcription vendor + Claude model open | AGREE-WITH-CHANGE | Benchmark supported, available models; treat the listed 5.5 identifiers and quality rankings as unverified. | Integration failure, unnecessary cost or poor safety extraction. |
| Demo versus Supabase baseline | AGREE-WITH-CHANGE | Current demo is implementation truth; historical Supabase is a recovery candidate requiring audit. | Estimates and security assumptions rely on absent functionality. |
| Istanbul–Gebze–İzmit pilot | AGREE-WITH-CHANGE | Start with verified Tuzla–Gebze–İzmit zones; western Istanbul and Ankara are expansion pipelines. | Thin supply produces misleading coverage and failed requests. |
| ₺149/249/399 per truck/month hypotheses | AGREE | Test with paid commitments, procurement constraints and support economics, excluding KDV consistently. | LOIs validate interest without validating sustainable revenue. |

**B. Contradictions and gaps**

| Finding | Document evidence / supplied code fact | Resolution |
|---|---|---|
| Historical functionality presented as current foundation | FINAL §2 describes real auth/jobs/chat/RLS; AI opening and MARKET §0.1 describe the demo branch. Supplied code has no DB. | Adopt a dated demo/staging/production truth table. Historical capabilities earn no implementation credit until reproduced. |
| Production voice sequencing conflicts | AI “Order of work” places B1 before A4–A6; FINAL §6 places intake after approvals, dispatch and fleet records; MARKET §5 resolves toward core reliability. | Explicitly supersede the AI document’s execution order. |
| “Two human gates” conflicts with automatic Gate 1 | MARKET executive decision and §4.2 allow a fleet cap; FINAL §3 rules 4–6 do likewise. | Describe Gate 1 as human approval **or recorded fleet preauthorisation**, not universally human. |
| Over-ceiling handling is inconsistent | AI A6 says warning; FINAL §3 rule 8 describes escalation and waiting; MARKET §4.2 says review flag. | Define whether travel/work is blocked, who releases it and what happens after hours. |
| Pilot extent varies | FINAL §1 spans Hadımköy–Ankara; AI A7 uses Istanbul–İzmit; MARKET §2 narrows initial operations. | Separate configured pilot zones from future target geography. |
| Payment cleanup misses earnings | Supplied code shows 18% mechanic fee; AI A5 focuses on Payment/Invoice. FINAL §5 requires zero Phase 1 provider commission. | Remove fee deductions and fictitious balances across earnings, receipts and dashboards. |
| Business identity requirements differ | AI A4 assumes VKN; MARKET §4.1 says “where applicable.” AI A5 implies ETTN; MARKET §3.1 makes document type conditional. | Advisor-approved entity/document matrix; no universal VKN/ETTN requirement. |
| Logging may collect excessive sensitive data | AI shared setup logs every input/output; MARKET §4.4 requires redaction/retention. | Store minimal structured outcomes; restrict raw audio/transcript retention and access. |
| Subscription revenue lacks an executable collection policy | FINAL §5 proposes subscriptions; MARKET §3.3 blocks subscription auto-billing pending advice. | Decide permitted manual invoice/collection flow before promising a paid SaaS pilot. |
| “Replay 24 migrations” assumes completeness | FINAL §6 and MARKET E3 mandate replay; supplied facts establish only reference migrations. | Audit dependencies and seed assumptions first; select and document a reproducible schema baseline. |
| Later-agent order ignores data prerequisites | AI B2 immediately compares “similar jobs”; FINAL §§6–7 and MARKET §4.4 defer richer agents. | Start with deterministic variance text; historical comparisons require comparable, sufficiently populated data. |

The supplied US defaults also directly fail MARKET TR-01–TR-04: six languages with English default, dollars, miles, Georgia location, DOT/MC and ComCheck. A Next.js demo approval page does not establish live fleet authentication, authorisation or auditable approvals.

**C. Prioritised issues and fixes**

These are **launch risks**, not verified source-code vulnerabilities.

| Priority | Issue | Concrete fix |
|---|---|---|
| **P0 if exposed to real users** | In-memory state cannot enforce durable ownership, tenant isolation or binding approvals. | Fence demo from live use. Establish persistent auth/data and server-enforced transitions before accepting real jobs. |
| **P0 if used operationally** | No demonstrated protection against conflicting claims, approvals or quote changes. | Transactional claim/decision endpoints; quote-version binding; idempotency keys; cross-tenant and concurrency tests. |
| **P1** | Payment and 18% earnings displays misrepresent the proposed operating model. | Remove simulated charge success, settlement, commission and payout claims; distinguish invoice record from external-payment report. |
| **P1** | >25% escalation has no complete state machine. | Require reason for any overrun; explicit review hold above threshold; log operator disposition plus payer approval; define cancellation/waiting path after hours. |
| **P1** | Quote amendments and approval races are underspecified. | Version drafts; invalidate affected approvals/tokens on revision; freeze accepted versions. Define rejection, reissue and same-fault supplementary-work rules. |
| **P1** | Fleet cap is ambiguous. | Store who authorised it, amount, scope, expiry and revocation. Recheck membership, cap and quote version atomically at approval. |
| **P1** | Provider qualification lacks a concrete activation checklist. | Make capability, equipment, documents, zone/category and hours hard eligibility gates; suspension must revoke active access/offers. |
| **P1** | Safety escalation assumes staffed support that ends at 20:00. | Show immediate safety guidance without waiting for AI/operator response; provide an explicit unavailable-support path and coverage-aware request flow. |
| **P1** | Privacy and public intake protections are incomplete. | Resolve processor/transfer basis before real audio; authenticate uploads, limit size/duration/rate, restrict storage and define deletion. Never trust LLM confidence alone. |
| **P2** | Currency/KDV and financial reporting contracts are incomplete. | Define gross/net line totals, rounding, caps and export units; preserve quoted/approved/invoiced/self-reported amounts separately. |
| **P2** | Pilot and AI evaluation lack numerical release thresholds. | Define metric denominators, time windows and safety false-negative thresholds; use a held-out voice set and deterministic fallback tests. |
| **P2** | Two developer-week preparation cap conflicts with potentially substantial backend restoration. | Timebox baseline reproduction; log failures and re-estimate before authorising the larger build. |
| **P3** | Multiple “baseline” documents and unsupported model defaults invite drift. | Publish one precedence/decision register; mark superseded sequencing and speculative vendor/model entries. |

**D. Next five engineering tasks after A1/A2/A3/A7**

Production work remains conditional on Phase 0 gates and the preparation budget.

1. **Establish the backend baseline.** Audit reference migrations, reproduce isolated staging, implement durable auth/tenant membership, fixture fences and minimal request/truck persistence. Prove cross-tenant denial.
2. **Complete A4/A5 and provider verification.** Turkish entity/document fields, accurate direct-payment screens, zero Phase 1 commission, staff roles and approve/suspend controls.
3. **Build A6 and transactional gates.** Itemised kuruş quotes, version-bound approvals, cap preauthorisation, immutable acceptance, token expiry/concurrency and explicit overrun holds.
4. **Implement deterministic dispatch and operational recovery.** Server eligibility, atomic claim, offer expiry/outbox retries, linked tow independence, no-provider and after-hours paths; expose exceptions in `/ops`.
5. **Complete one auditable fleet job through invoice record.** Truck history, traceable approved/invoiced totals, document-type-aware attachments, statement/export and cross-role failure tests.

Then release B1 behind a flag after its privacy and evaluation gates. Vendor benchmarking can happen earlier using consented sandbox samples.

**E. Questions requiring founder or advisor decisions**

**Founder**

- Is MARKET’s stricter sequencing/payment block formally authoritative, with FINAL governing remaining product rules?
- Which exact pilot zones, categories and hours have confirmed primary and fallback suppliers?
- Does a >25% overrun require operator clearance **and** payer approval? Can anyone override it after hours?
- What does Gate 1 preauthorise: travel only, or any inspection/diagnostic cost? Who bears that cost if no repair proceeds?
- How are same-fault discoveries, quote revisions, cancellation and disputed completion handled?
- Who owns the desk, escalation rota and cash budget? Which commercial gates have actually passed?
- What paid commitment and service-cost evidence will select the subscription price?

**Turkish legal/accounting advisor**

- Which entity/registrations, marketplace terms, provider credentials and insurance apply to this exact repair/tow model?
- Which cancellation, warranty and liability rules apply to owner-operators versus commercial fleets?
- Who invoices each service, what tax treatment applies, and which identity/fiscal-document fields are mandatory?
- How may Fleet Insight subscriptions be invoiced and collected while job settlement remains direct?
- What KVKK basis, notices, retention and cross-border processing arrangements cover GPS, audio, transcripts and documents?
- What evidence may justify an external-payment status, and how should disputed reports be represented?

The supplied research links and commercial claims remain document evidence; this review does not independently verify them.