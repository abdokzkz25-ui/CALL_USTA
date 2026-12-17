# Call Usta Türkiye — Decision log

Rule: when two plans disagree, the stricter safe option wins, and the conflict is written down here.
Precedence (from the master prompt): founder decisions → safety/financial invariants in `docs/product/CALL_USTA-FINAL-PLAN.md` → code truth → `docs/product/CALL_USTA-TURKEY-AI-PLAN.md` → market research snapshot.

Independent review of the plans: [reviews/2026-10-23-codex-plan-review.md](reviews/2026-10-23-codex-plan-review.md) (Codex, `gpt-6.1-sol`).
Code review of this batch: [reviews/2026-10-23-codex-code-review.md](reviews/2026-10-23-codex-code-review.md): no P0; 1 P1 fixed and re-reviewed; no open P0/P1.

## Decided and implemented (2026-10-23, localisation batch A1 / A2 / A3 / A7)

| # | Decision | Where | Codex verdict |
|---|---|---|---|
| D1 | Turkish is the default language. **Founder update (same day):** the app also offers English, Arabic, Russian and Farsi for foreign drivers on Turkish routes; Arabic and Farsi are RTL. es/pa/uk were removed (still in git history). The ar/ru/fa wording still needs native-speaker review. | `callusta-app/src/i18n/` | Agree (Codex reviewed TR+EN) |
| D2 | All money is shown as `₺` with Turkish formatting (`₺6.750`, `₺1.234,50`) through one helper. | `callusta-app/src/lib/money.ts`, backoffice `src/lib/money.ts` | Agree |
| D3 | Demo amounts stay whole-lira numbers in the in-memory demo. **Integer kuruş is required at the server/DB layer** when Supabase returns (Batch 2), not in the demo. | — | Agree (apply from the first persisted value) |
| D4 | Distances, radii and ETAs in km (`haversineKm`, 50 km/h average road speed). Demo column names became `service_radius_km` / `service_area_km`. The legacy SQL still says `_mi` → needs a forward migration in Batch 2. | `lib/geo.ts`, `data/demoDb.ts` | Agree (convert the stored unit contract, not just labels) |
| D5 | Driver location comes from real GPS (high accuracy) with a draggable pin; tapping the map also moves it. The status line shows accuracy and fix time, warns at >100 m accuracy or >5 min old, and has a "use my GPS" refresh. **Help can't be requested until there's a GPS fix or the driver has placed the pin**, so no job ever goes out with the fallback coordinate. | `screens/HomeScreen.tsx`, `lib/location.ts`, `data/fixtures.ts` (`driverPin`) | Agree (also store accuracy/time server-side later) |
| D6 | Fallback map centre is TEM Otoyolu at Gebze, the middle of the pilot corridor. | `data/fixtures.ts` | Agree-with-change: start with verified Tuzla–Gebze–İzmit zones |
| D7 | Demo data is Turkish and **fictional** (Kemal Usta Mobil Dizel, Körfez Demo Çekici, …). The real businesses in the research doc are leads only and never appear in the app. | `data/fixtures.ts`, `data/demoDb.ts`, backoffice `lib/demo/db.ts` | Agree |
| D8 | The "MC / DOT #" field is relabelled as tax number (VKN). Full A4 (trade name, plate validation, VKN only where applicable) comes later. | `i18n/en.ts` | Agree-with-change: VKN "where applicable", per advisor |
| D9 | The back office has Turkish UI only (no language toggle yet). Demo data adds a truck plate and location to jobs, and `mc_dot_number` → `tax_number`. The legacy SQL needs a forward migration. | `callusta-backoffice/src/` | — |

| D10 | Fleet dashboard: KPI row, a live map of the fleet's own trucks (Leaflet + OpenStreetMap, snapshot at page load), jobs by status, and spend by category and truck. Every query and server action is scoped to the manager's fleet; a second demo fleet proves the isolation. | `callusta-backoffice/src/app/fleet/` | Codex: 1 P1 fixed — [review](reviews/2026-10-23-codex-backoffice-review.md) |
| D11 | Public Turkish landing page at `/`: pilot corridor only, says payment goes directly to the provider, no testimonials or metrics. The hero illustration was generated with Codex. The welcome screen and back office use the "Usta Çağır" logo. | `callusta-backoffice/src/app/page.tsx`, `public/` | No misleading claims found |

**Open founder question:** the logo says **"Usta Çağır"** while the app and site still say "Call Usta". Is "Usta Çağır" the Turkish brand name?
**Advisor question:** showing employer fleets their drivers' positions is employee monitoring under KVKK. It needs a notice and a legal basis before real use.

## Not changed in this batch (deliberately)

- **Payment screen** (card/Stripe mock, ComCheck, fleet) and the **18% platform fee** on mechanic earnings are untouched, only translated. Both conflict with the plan's Phase 1 "direct payer → provider, zero commission, payments blocked pending advisor". Codex rates this **P1**. They are next, in A5.
- `isRTL` plumbing stays in the screens; it's always false now. It can be deleted in a cleanup pass.
- `jobsRepository` fallback names (`'Your mechanic'`) are data-layer strings and only appear when a profile is missing.
- Seeded open-pool demo jobs sit near Gebze. A mechanic testing from outside Türkiye with GPS on won't see them within their radius (the same limitation existed with the US data).

## Conflicts between the plans (from the Codex review) — need a founder call

1. **Order of work:** TURKEY-AI-PLAN puts B1 voice intake right after localisation. FINAL-PLAN and the research doc put the core workflow first (persistence, approvals, dispatch). **Proposed:** adopt the stricter order. B1 ships behind a flag after the core flow works; vendor benchmarking can start earlier on consented samples.
2. **Over 25% above the approved ceiling:** the plans say variously "warning", "escalation" and "review flag". **Proposed:** a blocking hold that needs a reason from the provider, an operator decision and a new payer approval. The after-hours path is still to be defined.
3. **Gate 1:** "human approval" vs "fleet cap". **Proposed:** human approval *or* a recorded, revocable fleet pre-authorisation (who, amount, scope, expiry).
4. **Pilot geography:** FINAL spans Hadımköy–Ankara, the AI plan uses Istanbul–İzmit, the research narrows it further. **Proposed:** configure only verified Tuzla–Gebze–İzmit zones; everything else is an expansion pipeline.
5. **VKN / ETTN** are not universal requirements. The advisor needs to provide an entity/document matrix.

## AI agents (founder decisions)

- **2026-11-06:** Voice-to-quote (mechanic) and the job-status assistant (driver) were added to Phase 1 alongside Yol Asistanı intake. All AI stays behind `AGENTS_ENABLED` / `EXPO_PUBLIC_AGENTS_ENABLED` (default off), as conflict #1 proposes. Spec: `docs/superpowers/specs/2026-11-06-ai-agents-design.md`.
- **2026-11-22:** The model and speech-to-text providers can be swapped with `LLM_PROVIDER` / `STT_PROVIDER`. OpenAI is the code default. Development runs on Groq (free tier: `openai/gpt-oss-120b` + `whisper-large-v3-turbo`).

- **2026-11-23:** Usta "hands-free" mode approved. New jobs are read aloud (text-to-speech), and the usta answers by voice ("Kabul" / "Fiyat …" / "Geç"). This reverses the spec's non-goal "no text-to-speech" for this case.
- **2026-11-23: PRO auto-quote, safe version (exception to "no agent sets prices")**
  - The usta fills in their own price list once. Plain code, never the model, computes a **price range** from it, using item ranges, km × the usta's rate, and the usta's night surcharge.
  - It is opt-in, on the paid plan only.
  - Every send has a 10-second veto ("Dur").
  - The final itemised quote must stay inside the approved range.
  - Needs a spec update and plan before any build; design is on the Usta Çağır agents canvas.

## Advisor-gated (no code until signed off)

`PAYMENTS_ADVISOR_APPROVED=false`. No PSP integration, card capture, payouts, commission deductions or "paid" states.
Open questions for the Turkish legal/accounting advisor are in section E of the Codex review.

## Next 3 engineering tasks (proposed)

1. **A5 + fee cleanup:** remove the card/ComCheck charge flow and the 18% fee. Show "amount owed, pay the provider directly" plus an optional e-invoice/ETTN field.
2. **Backend baseline:** audit the 24 reference migrations, stand up an isolated staging Supabase, and add a forward migration for `_mi` → `_km`, kuruş amounts and pin accuracy/time. Prove that cross-tenant access is denied.
3. **A6 itemised, versioned quotes** with the blocking >25% hold (decision 2 above).
