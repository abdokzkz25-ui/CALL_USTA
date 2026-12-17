# Call Usta: Turkey + AI Agents Build Plan

**Date:** 21 October 2026
**Starting point:** branch `demo/remove-supabase`. Both apps run on in-memory demo data with no database (see README → Demo mode).
**Relationship to `docs/product/CALL_USTA-FINAL-PLAN.md`:** that plan covers the business, the phases and the launch gates. This one covers the engineering steps to turn the current demo into a Turkish product driven by AI agents. Its rules still apply: **AI never sets prices, approves anything, assigns jobs or moves money.**

---

## Part A: Make it work in Turkey

| # | Change | Where in the code |
|---|---|---|
| A1 | **Languages: Turkish (default) and English only.** Remove Arabic, Spanish, Punjabi, Russian and Ukrainian. | `callusta-app/src/i18n/` |
| A2 | **₺ lira and kilometres everywhere**: prices, search radius, map distances, receipts | `lib/geo.ts` (miles → km), `data/fixtures.ts`, ~10 screens, `lib/receiptHtml.ts`, backoffice fleet page |
| A3 | **Real driver location**: the phone's GPS plus a map pin the driver can drag to correct it, replacing the fixed US coordinate. Handle location being denied or out of date. | `HomeScreen`, `lib/location.ts` |
| A4 | **Turkish business fields**: tax number (VKN) and trade name for providers; licence plate for trucks. Remove the US-only DOT/MC numbers and ComCheck. | `AuthScreen`, `PaymentScreen` |
| A5 | **"Pay the provider directly" wording**: remove the demo card/ComCheck payment, show the amount owed, and let the provider attach their e-invoice number (ETTN). | `PaymentScreen`, `InvoiceScreen` |
| A6 | **Itemised quotes**: separate parts / labour / travel lines that can't be changed once accepted. Show a warning when the final price is more than 25% over the approved range. | `QuoteScreen`, `MechanicJobScreen`, demo DB |
| A7 | **Turkish demo data**: Istanbul–Gebze–İzmit locations, Turkish provider names, prices in ₺ | `callusta-app/src/data/demoDb.ts`, `callusta-backoffice/src/lib/demo/db.ts` |

---

## Part B: AI agents

### Shared setup (every agent)

- **Runs on the backoffice server** (`callusta-backoffice`, new `/api/agents/*` routes). The phone app calls those routes, so AI service keys never ship inside the app.
- **Limited tools:** each agent can only use a short list of tools it's allowed.
- **Fixed answer format:** each agent returns its answer in a set structure, and the app checks it before using it.
- **Run log:** every run records its input, output, time taken and cost.
- **Manual fallback:** if the agent fails, the user gets the normal form or flow instead.
- **Ordinary code, not AI:** dispatch, choosing who gets the job, price maths, approval deadlines and expiry.

### B1: Yol Asistanı (voice intake), built first

**Job:** the driver speaks (or types) in Turkish or English. The agent turns the speech into text, works out what's wrong, and fills in the job request.

**How it works:**
1. The driver records a voice note in the app. Typing stays available as a backup.
2. The app uploads it to `/api/agents/intake`.
3. **Speech-to-text:** a transcription service turns the voice note into text and detects the language. Claude can't take audio directly; it accepts text, images and PDFs. This step goes behind a swappable interface so the service can be changed later.
4. **Understanding:** Claude reads the text and returns a draft request:
   - problem category and details
   - whether the truck can move
   - repair, tow, or tow + repair
   - safety flags: blocking traffic, fire or smoke, highway shoulder, injury
   - any truck details or landmark mentioned
   - which fields it isn't sure about
5. If something important is missing, it asks **at most 2 follow-up questions**, in the driver's language.
6. **The driver confirms** the summary and the GPS map pin before the job is created. Safety flags or a low-confidence result also alert an operator.

**Testing:** before relying on it, test it on about 50 Turkish/English voice notes recorded in real conditions (roadside noise, accents, mixed languages).

**Needs:** an audio-recording package for the phone app (Expo's recording module), plus keys for the transcription service and the Claude API.

#### Open decision 1: transcription service (decide later)

| Option | Turkish quality | Cost / effort |
|---|---|---|
| OpenAI speech-to-text (Whisper / gpt-4o-transcribe) | Strong; handles accents and noise | Pay per audio minute; simplest to integrate |
| Google Cloud Speech-to-Text (`tr-TR`) | Good | Pay per audio minute; needs a Google Cloud account set up |
| Self-hosted open-source Whisper | Similar to OpenAI's | No per-minute fee, but a GPU server to rent and maintain |

#### Open decision 2: which Claude model (decide later)

| Option | Notes |
|---|---|
| Claude Opus 5.5 (`claude-opus-5-5`) | Strongest at understanding messy, mixed-language speech; the default |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | Cheaper; likely enough for this narrow task |
| Claude Haiku 5.5 (`claude-haiku-5-5`) | Cheapest; choose only if the 50-note test shows it's accurate enough |

Decide by running the 50-note test on each option and comparing accuracy and cost.

### Later agents, in order

| # | Agent | What it does | Who keeps control |
|---|---|---|---|
| B2 | Quote explainer | On the approval screen, explains in plain Turkish how the quote compares to the agreed range and to similar jobs | Explanation only; never approves |
| B3 | Fleet copilot + Monday digest | Answers fleet managers' questions from read-only fleet data, plus a weekly summary | Read-only |
| B4 | Invoice reader | Reads a photo or PDF of an invoice and pulls out the total, tax number (VKN), date and ETTN | An operator resolves mismatches |
| B5 | Onboarding reader | Pre-fills a provider's signup from their documents | An operator approves the provider |
| Later | Post-job follow-up, mechanic diagnosis helper, fraud summaries | Need real job data first | A person decides every time |

---

## Order of work

1. **A1 + A2 + A3 + A7**: the demo looks and works Turkish.
2. **B1 voice intake agent**, plugged into the "request help" screen. Needs decisions 1 and 2.
3. **A4 + A5 + A6**: Turkish business fields and the itemised quote/approval flow.
4. **B2 → B5**, one at a time.

## Open decisions (summary)

1. Transcription service for B1 (options above).
2. Claude model for B1 (options above).
3. Whether `docs/product/CALL_USTA-FINAL-PLAN.md` is formally adopted as the business baseline.
