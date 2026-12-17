# Usta Çağır web app

**Live:** https://call-usta-backoffice.callusta.workers.dev

One Next.js app with a dashboard for each role: fleet managers, drivers, mechanics, tow companies, support and admins. Drivers and providers do their on-the-road work in the [mobile app](../callusta-app).

## Screenshots

![Landing page](docs/screenshots/01-landing.png)

| Sign in | Fleet application |
|---|---|
| ![Sign in](docs/screenshots/02-login.png) | ![Fleet application form](docs/screenshots/03-fleet-application.png) |
| **Application received** | **Fleet waiting for approval** |
| ![Application received](docs/screenshots/04-application-received.png) | ![Fleet waiting for approval](docs/screenshots/05-fleet-pending.png) |
| **Admin: application review** | **Admin: users** |
| ![Application review](docs/screenshots/06-admin-application-review.png) | ![User management](docs/screenshots/07-admin-users.png) |
| **Fleet dashboard** | **Fleet overview (demo data)** |
| ![Fleet dashboard](docs/screenshots/08-fleet-dashboard.png) | ![Fleet overview](docs/screenshots/11-demo-fleet-overview.png) |
| **Live map** | **Job approvals** |
| ![Live map](docs/screenshots/12-demo-live-map.png) | ![Job approvals](docs/screenshots/13-demo-job-approvals.png) |
| **Fleet vehicles** | **Fleet dashboard on a phone** |
| ![Fleet vehicles](docs/screenshots/09-fleet-vehicles.png) | <img src="docs/screenshots/10-fleet-mobile.png" alt="Fleet dashboard on a phone" width="260"> |

All names, companies and plates in these images are made up.

## Demo mode

When Supabase is unset, data lives in memory in
`src/lib/demo/db.ts` (seeded fictional fleets, drivers and pending approvals)
and resets when the server restarts. Password for every demo account:
`demo1234`.

For a public showcase deployment, set `NEXT_PUBLIC_DEMO=1` and a server-only
`DEMO_SESSION_SECRET` (at least 32 random bytes), and do not configure Supabase
credentials. Public demo sessions are signed and expire after eight hours.
When the demo flag is set, Supabase configuration is ignored so the demo cannot
read or mutate live database rows.
The demo dashboard is read-only, fleet data is tenant-filtered, and signup and
account-request collection are disabled. The demo credentials and all seeded
data are public fiction; never enter real personal or fleet information.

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

### Admin user controls and fleet applications

Apply the latest migration in `supabase/migrations` before deploying the new fleet CSV intake or `/admin/users` page. Sign in with `npx cf auth login`; the Worker also needs the Supabase **service-role** key as a Cloudflare secret for account removal and Auth session bans. Set it with `npx cf workers secrets update SUPABASE_SERVICE_ROLE_KEY --worker call-usta-backoffice`. Keep this key server-only and never use the publishable/anon key for Auth Admin operations.

## How the pieces fit

- `src/proxy.ts` — Next.js 16 renamed `middleware.ts` → `proxy.ts`. Redirects anyone who is not signed in to `/login` (coarse gate — logged in or not).
- `src/lib/auth/require-role.ts` — the fine-grained gate, called from each section's `layout.tsx` (`/fleet`, `/driver`, `/mechanic`, `/towing`, and `/admin/applications` each require the matching role; admins can access every dashboard). A logged-in user with the wrong role gets redirected to *their* home, not a 403 page.
- `supabase/migrations/0001_init_backoffice.sql` — `profiles` (role, linked 1:1 to `auth.users`, auto-created by a trigger on signup) + the new Fleet/Support entities from the Chassis doc §05 (`fleets`, `fleet_drivers`, `fleet_invoices`, `support_tickets`, `verification_reviews`), all with Row-Level Security policies — the database itself enforces who can see what, not just app code.

## Test

```bash
npm run lint && npm run typecheck && npm test
npx supabase start && npx supabase test db   # needs Docker
```

## Database changes

Add a new file to `supabase/migrations`; never edit one that is already applied. Production changes go through the `Migrate` workflow:

1. Push a `db-dryrun-<name>` tag and check the list of pending files.
2. Push a `db-apply-<name>` tag to apply them.

Do not apply migrations from the Supabase dashboard or MCP. They get different version numbers there, and the workflow then refuses to run.

In SQL role checks use `is distinct from`, not `<>`: `current_role()` is NULL for suspended accounts.

## Deploy

```bash
npm run deploy:vinext
```

This builds the app and deploys it to Cloudflare Workers. Apply any new migration first.
