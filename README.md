# Call Usta — Save Our Truck

On-demand roadside repair and towing for truck drivers, mechanics, towing companies, and fleets.

## Structure

- **`callusta-app/`** — driver/mechanic/towing-company mobile app (Expo/React Native)
- **`callusta-backoffice/`** — fleet manager + support/ops dashboard (Next.js)
- **`docs/`** — architecture, workflow, and pricing/policy documentation
- **`SAD.md`** — Software Architecture Document (ADR log, decisions, current build status)
- **`wireframes/`** — early design references

Each app has its own `README.md` with setup instructions.

## Demo mode (current)

Both apps currently run **without a database** — Supabase has been removed and
replaced by in-memory demo data, so there are no keys or `.env` files to set up.
Data resets whenever the app (or the Next.js server) restarts, and the two apps
don't share data with each other.

- **Mobile app** (`callusta-app/src/data/demoDb.ts`): any email/password logs
  in. A simulated mechanic/tow company/fleet manager responds on its own every
  few seconds, so a full job can be walked through on one phone. Use
  `fleet@demo.callusta` / `demo1234` for the fleet-driver flow.
- **Back office** (`callusta-backoffice/src/lib/demo/db.ts`): sign in with
  `manager@demo.callusta` / `demo1234`.

The SQL schema in `callusta-backoffice/supabase/migrations/` is kept as the
reference for when a real database is connected again.
