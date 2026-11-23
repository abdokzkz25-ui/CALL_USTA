# Call Usta Back Office

Fleet + Support, one Next.js app (ADR-9 in the [Chassis doc](https://claude.ai/code/artifact/4c1de010-9aa9-41b1-ad67-fe1ba0f2456f)). Not for drivers or mechanics — that's the Expo app in `../callusta-app/`.

**Demo mode:** no database. Supabase was removed; data lives in memory in
`src/lib/demo/db.ts` (seeded fleet, drivers and pending approvals) and resets
when the server restarts. Password for every demo account: `demo1234`.

| Login | Fleet | Use it for |
|---|---|---|
| `marmara@demo.callusta` | Marmara Kuzey Lojistik A.Ş. (48 trucks, 44 drivers) | The showcase demo: 3D live map, every job state |
| `manager@demo.callusta` | Anadolu Demo Lojistik (14 trucks) | Small-fleet view, matches the mobile app's fleet driver |
| `manager2@demo.callusta` | Marmara Demo Nakliyat | Proves fleets can't see each other's data |

All companies, people and plates are fictional (decision D7).

### Showcase scenarios (marmara@demo.callusta)

Seeded in `src/lib/demo/marmaraKuzey.ts`; trucks drive along the corridor roads in `src/lib/demo/routes.ts`.

1. **Gate 1, price range** · 34 MKL 005 reefer not cooling, frozen cargo on TEM Dilovası. Approve or decline before the usta leaves.
2. **Gate 2, firm price, escalated** · 34 MKL 012 gearbox stuck in 6th, ₺38.400. The driver pressed "notify again", so the card is red and the alert banner shows.
3. **Tow price** · 34 MKL 020 tow + repair at the Osmangazi Bridge approach, ₺14.500.
4. **Gate 2, small ticket** · 34 MKL 027 trailer tyre blowout on the Kuzey Marmara Otoyolu, ₺9.800.
5. **Usta on the way** · 34 MKL 002, won't start, D-100 Tuzla.
6. **Usta inspecting** · 34 MKL 008 overheating, TEM Kurtköy.
7. **Repairing** · 34 MKL 015 air-brake leak, approved ₺6.900.
8. **Waiting for a tow to the shop** · 34 MKL 033, loss of power near Sapanca.
9. **Searching for an usta** · 34 MKL 038 AdBlue fault, requested 2 minutes ago.
10. **No usta found** · 34 MKL 041, 02:10 at night on the O-5 near Orhangazi.
11. **Cancelled by the fleet** (sent to the contracted service) and **cancelled by the driver** (fixed it himself).
12. **History** · 18 completed jobs this month and 15 last month for the spend charts and month-on-month change; two trucks with stale GPS; 4 trucks parked at the Tuzla depot; one open and one used driver invite; monthly statements.

The map is MapLibre GL with free OpenFreeMap tiles (no API key). Moving trucks are animated at 20× speed and labelled as such on the map.

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Node 22+** — pinned via `.nvmrc`

## Setup

```bash
nvm use
npm install
npm run dev      # then open /login
```

## How the pieces fit

- `src/proxy.ts` — Next.js 16 renamed `middleware.ts` → `proxy.ts`. Redirects anyone without the demo session cookie to `/login` (coarse gate — logged in or not).
- `src/lib/auth/require-role.ts` — the fine-grained gate, called from each section's `layout.tsx` (`/fleet` requires `fleet_manager`/`admin`, `/support` requires `support_agent`/`admin`). A logged-in user with the wrong role gets redirected to *their* home, not a 403 page.
- `supabase/migrations/0001_init_backoffice.sql` — `profiles` (role, linked 1:1 to `auth.users`, auto-created by a trigger on signup) + the new Fleet/Support entities from the Chassis doc §05 (`fleets`, `fleet_drivers`, `fleet_invoices`, `support_tickets`, `verification_reviews`), all with Row-Level Security policies — the database itself enforces who can see what, not just app code.

## What's deliberately not here yet

- The full mobile-app schema (`jobs`, `quotes`, `payments`, `reviews`, `chat_messages` — SAD §7) — that's Step 0 of the Chassis doc's work order, wiring `callusta-app`'s fixture-backed `JobsRepository` to real Supabase calls. Written as its own migration when that starts, not bundled in here.
- Any actual Fleet or Support *features* (dashboards, ticket queues, invoice views) — Chassis doc §06 has the planned page inventory; build order (which one first) is still an open call.
- Visual polish — this skeleton uses plain inline styles, not the Call Usta brand system, on purpose. Styling is separate work from making auth/RBAC real.
