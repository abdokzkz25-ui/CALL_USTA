# Call Usta Back Office

Fleet + Support, one Next.js app (ADR-9 in the [Chassis doc](https://claude.ai/code/artifact/4c1de010-9aa9-41b1-ad67-fe1ba0f2456f)). Not for drivers or mechanics — that's the Expo app in `../callusta-app/`.

**Demo mode:** no database. Supabase was removed; data lives in memory in
`src/lib/demo/db.ts` (seeded fleet, drivers and pending approvals) and resets
when the server restarts. Sign in with `manager@demo.callusta` / `demo1234`.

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
