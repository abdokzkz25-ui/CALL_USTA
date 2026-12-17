# Plan: towing company dashboard (Phase 1.5) and parts marketplace (Phase 4)

Written 2026-12-14 by the Planner, from two research notes in Obsidian `Usta Cagir/Research/` dated 2026-12-14. Status: **draft. The owner must approve it, and answer the questions in §5.**

**Rollout status (2026-12-17):** T-01 and T-02 are applied in production as timestamped Supabase migrations corresponding to local `0031` and `0032`. Migration `0034` preserves the app's atomic tow-claim RPC path through the assignment guard. T-03 has pgTAP and 20-way concurrency coverage in CI; local verification passed all 136 pgTAP tests and the concurrency test produced exactly one winner. Migrations corresponding to `0029`–`0034` were applied sequentially on 2026-12-17 at the owner's direction; the backup restore drill is still outstanding. Local migration files use the timestamp versions recorded by Supabase to prevent reapplication.

Two facts from the code shape this plan:
- **A towing company is one user.** The rule `jobs.towing_company_id = auth.uid()` (migrations 0011 and 0021) only works for the owner, so letting the company's drivers see jobs needs a membership table.
- **Claiming a tow is a direct UPDATE allowed by a security rule** (0021), not the atomic RPC that the production plan requires. Phase 1.5 fixes this.

## 1. When each feature is built
| Feature | When | Why |
|---|---|---|
| A. Towing dashboard | **Phase 1.5:** after Phase 1, running alongside Phase 2. Cards T-01 to T-07 are web and database. T-08 and T-09 wait for Phase 2's app work. | About 70% already exists: the towing tables, the role, the tow pool, the tow-to-repair functions, the map and the mobile screens. There are no new vendors, so it stays at $0. Towing companies are supply: without them, tow requests go unanswered at launch. |
| B. Marketplace | **Phase 4, at least 3 months after launch.** It starts only once the legal items in §4 are settled **and** at least 50 shops are active. | It needs a company, iyzico Pazaryeri, e-archive invoicing and seller identity checks. Cash on site doesn't work for shipped goods. It is a second product with its own legal liability. |

## 2A. Towing module (`src/modules/towing`)
**Goals:** a towing company manages its trucks, drivers and documents. It claims tows from the pool, assigns a truck and driver, follows the job's status, and sees its earnings.

**Not in scope:** invoicing and payouts (cash at launch), insurer APIs, a history of GPS positions, a pricing engine.

**MVP:**
- A web dashboard at `/towing` with the job queue, active jobs, trucks, drivers, documents and an earnings list.
- On mobile, an owner dashboard plus a driver mode that shows only the jobs assigned to that driver.

**Later:** live truck GPS on the dashboard, on-time and ETA statistics, a ratings tab, per-driver commission, and invoices once iyzico is live.

**How it connects to existing modules:**
- **Identity:** owns roles, signup and identity documents.
- **Jobs:** keeps the job state machine. Towing changes jobs only through its functions.
- **Dispatch:** owns the tow pool and the claim function.
- **Location:** drivers' positions are sent through Realtime Broadcast.
- **Reviews:** a `rating_avg` aggregate on the towing company.
- **Earnings:** the `final_price` of completed jobs.

**New tables (migration 0028), all protected by row-level security:**
- `tow_trucks`
  - Columns: company_id, plate (unique), type (flatbed, wheel_lift or heavy), capacity_kg, active.
  - The owner can create, edit and delete trucks. Company members can read them.
- `tow_company_members`
  - Columns: company_id, user_id, role (owner or driver), active.
  - Drivers join through invitations, reusing the 0023 invite pattern.
  - A helper function `is_tow_member()` checks membership without the recursion bugs fixed in 0012 and 0024.
- Two new columns on `jobs`: `tow_truck_id` and `tow_driver_id`. The assigned driver can read that job.
- `company_documents`
  - Columns: owner_id, kind (K belgesi, insurance, licence or ruhsat), truck_id, path, expires_on, verified_by, verified_at.
  - A daily scheduled job posts a `document_expiring` event 30 days and 7 days before a document expires.

**New functions:**
- `rpc_claim_tow(job, truck)`: claims a tow atomically and replaces the direct-update rule.
- `rpc_assign_tow_driver`
- `rpc_tow_earnings`

**Storage:** a private `company-docs` bucket, laid out as `{owner}/{doc}`. PDF, JPEG, PNG or WEBP only, up to 5 MB. Files are opened through signed links that expire after 60 seconds.

**Realtime:**
- The job queue updates live from changes to `jobs` for that towing company. This replaces the mobile app's polling every 4 seconds.
- Each tow job has a Broadcast channel `tow:{job}` for the driver's position. A position is saved every 10–15 seconds.

## 2B. Marketplace module (`src/modules/marketplace`)
**Goals:** one account on web and mobile. Drivers and fleets buy parts, tools and modification parts. Verified mechanics, shops and towing companies sell them.

**Not in scope:** our own delivery (sellers ship and add a tracking number), auctions, used safety-critical parts, and cash on delivery at the start.

**MVP, web first:**
- Listings with photos, search using Postgres full-text search, and product pages.
- Checkout through iyzico Pazaryeri's hosted payment form.
- Sellers see their orders and ship them with a tracking number. Buyers confirm delivery or request a return.

**Later:** search by vehicle fit, seller ratings, coupons, and suggesting parts from a repair quote.

**New tables:**
- `seller_profiles`
  - Columns: legal name, tax or ID number (VKN/TCKN), IBAN, iyzico sub-merchant key, verification status.
  - Only an admin can change the verification status.
- `products`
  - Columns: origin (original, TSE-certified equivalent, or aftermarket), TSE certificate number, OEM number, price in kuruş, stock, search index.
  - A database rule blocks safety-critical categories until we have a legal opinion.
- `orders`
  - Statuses: awaiting payment, paid, shipped, delivered, completed, return requested, refunded, cancelled.
  - The status changes only through server functions and the payment provider's webhook.
- `order_items`: each line keeps a copy of the product's title and price at the time of purchase.
- `einvoices`: the e-archive invoice for each order.

**Storage:** a public `product-photos` bucket, laid out as `{seller}/{product}/{n}`. JPEG, PNG or WEBP only, up to 2 MB each, at most 6 photos per product.

**Payments:** a `PaymentPort` interface with an iyzico adapter behind it, so the marketplace never calls iyzico directly. A future e-invoice provider uses the same pattern.

**Mobile:** browse, order tracking and the seller's order inbox. Checkout opens in a web view.

## 3. Task cards
Every card also has to pass these checks:
- security tests with 2 users, proving one company or seller can't access another's data
- a Tester pass
- a review with no P0 findings

**Phase 1.5, towing:**

| Card | Task | Runs |
|---|---|---|
| T-01 | Migration 0031: towing tables, membership helper and the new job columns | implemented |
| T-02 | `rpc_claim_tow` and `rpc_assign_tow_driver`, remove the direct-update claim rule, and guard assignment writes. Exactly 1 winner out of 20 simultaneous claims. | implemented; migration 0032 |
| T-03 | Two-company pgTAP isolation and 20-way concurrency tests, blocking in CI | added; local pgTAP and concurrency runs passed |
| T-04 | `company-docs` storage, document expiry events, admin verification | with T-05 |
| T-05 | `/towing` dashboard: layout and live job queue (Turkish and English) | with T-04 |
| T-06 | Trucks and driver invitations | after T-05 |
| T-07 | Earnings list and CSV export | with T-06 |
| T-08 | Mobile owner dashboard on live data, replacing the 4-second polling (needs Phase 2) | with T-09 |
| T-09 | Mobile driver mode: assigned jobs and position sharing | with T-08 |
| T-10 | Merge, CI and handoff | last |

**Phase 4, marketplace:**

| Card | Task | Runs |
|---|---|---|
| M-01 | Verify every item in §4 with official sources, or mark it "needs a lawyer" | first |
| M-02 | Migration: marketplace tables, safety-category rule, search index | after M-01 |
| M-03 | Photo storage with limits enforced on the server | with M-04 |
| M-04 | Seller identity checks (reusing T-04), admin approval | with M-03 |
| M-05 | Catalogue, search and product page. Search under 300 ms with 10k products. | after M-02 |
| M-06 | `PaymentPort` and iyzico Pazaryeri in sandbox. The webhook is signed and can't be applied twice. | after M-02 |
| M-07 | Cart and checkout. Stock is reduced atomically, so nothing is oversold. | after M-06 |
| M-08 | Order handling: shipping, delivery confirmation, returns within 14 days | after M-07 |
| M-09 | e-archive invoice integration | with M-08 |
| M-10 | Mobile: browse, order tracking, seller inbox (checkout in a web view) | with M-08 |
| M-11 | Security review: payments, users accessing each other's data, uploads | after M-08 |
| M-12 | Merge, CI and handoff | last |

## 4. Marketplace legal and payment prerequisites (all unverified)
1. **Company:** a limited şirket. iyzico Pazaryeri and e-archive invoicing need a tax number (VKN), and a sole-trader business may not be accepted.
2. **iyzico Pazaryeri:**
   - Do they accept individual sellers, or only companies?
   - The commission (about 2.49% + 0.25 TL, from an unofficial source).
   - When sellers get paid.
   - The name on the seller's bank account must match their tax certificate.
3. **Seller checks:**
   - What to collect: tax certificate, VKN or TCKN, and an IBAN in the seller's own name.
   - Check Law 6563 Article 10, and the size thresholds in its Annex 2 (updated 2026-03-13).
4. **Invoices and tax:**
   - The seller invoices the buyer, and the platform invoices its commission to the seller.
   - Check the marketplace tax withholding under Law 7524.
   - Choose an e-invoice integrator.
5. **Returns:** the 14-day right of withdrawal applies. It's unclear which exceptions in Article 15 of the distance contracts regulation cover auto parts.
6. **Part labels:**
   - Each part is labelled original, equivalent (with TSE certificate and hologram, under a 2015 circular) or aftermarket.
   - A rule on insurance-repair parts dated 12.06.2026 comes from a single source.
7. **Safety-critical parts:** blocked until we have a legal opinion. These include brakes, steering, tyres and airbags.
8. **KVKK:** a privacy notice, and sellers receive only the name, address and phone number needed to ship.

**The owner must decide:**
- when to form the company
- the commission rate
- whether individual mechanics can sell
- whether used parts are allowed
- the policy on safety-critical parts
- the budget for the e-invoice provider

## 5. Risks, costs and open questions
**Risks:**
- Changing the security rules on jobs for drivers could bring back the recursion bugs (only the helper function may be used there).
- The marketplace makes us legally liable for what sellers sell.
- iyzico may reject some sellers.
- Photo storage keeps growing.
- Scope creep pulling attention away from Phase 3.

**Costs at about 1,000 users:**
- Towing fits within Supabase's free plan.
- Marketplace photos come to about 5.4 GB for 3,000 products, over Supabase's 1 GB free storage. The options are Cloudflare R2 (10 GB free) or Supabase Pro at $25 a month.
- The marketplace also costs money in iyzico fees, the e-invoice integrator (estimated at roughly ₺2–5k a year, unverified), and forming the company plus an accountant.

**Questions for the owner:**
1. Should towing companies have several drivers, each with their own login, at launch?
2. Is the K belgesi mandatory, or only a warning?
3. Will an admin check towing companies' documents by hand at launch?
4. What commission rate for the marketplace?
5. Can individual mechanics sell, or only companies?
6. Are used parts allowed?
7. R2, or $25 a month for photo storage?
8. Do you accept the marketplace's start conditions (legal items settled and at least 50 active shops)?

Related: [[principles/foundational-thinking]], [[principles/subtract-before-you-add]]
