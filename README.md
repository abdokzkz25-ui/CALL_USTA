<p align="center">
  <img src="docs/images/brand/logo.png" alt="Usta Çağır logo" width="260">
</p>

<h3 align="center">On-demand roadside repair and towing for trucks and fleets in Türkiye</h3>

<p align="center">
  <a href="https://call-usta-backoffice.callusta.workers.dev"><strong>Open the web app</strong></a>
  · <a href="#mobile-app">Mobile app</a>
  · <a href="#getting-started">Getting started</a>
  · <a href="docs/README.md">Documentation</a>
</p>

## The goal

When a truck breaks down, the driver has to find someone who can fix it, often without knowing the price. The company paying for the repair usually finds out afterwards.

**Usta Çağır** ("Call a Mechanic") connects the driver with a mechanic or tow company, and keeps the fleet manager in control of the cost. The driver asks for help, a provider gives a price including VAT, and **no fleet job moves forward without the fleet's approval**.

The pilot area is the Tuzla – Gebze – Dilovası – İzmit corridor.

**Status, what is left and how to do it:** [docs/STATUS.md](docs/STATUS.md)

## Two products, one platform

| | Mobile app | Web app |
|---|---|---|
| **Used** | On the road | At the desk |
| **For** | Drivers, mechanics, tow companies | Fleet managers, support, admins, plus overviews for drivers, mechanics and tow companies |
| **Goal** | Get a stopped truck moving again | Approve costs, manage vehicles and see where the money goes |
| **Code** | [`callusta-app/`](callusta-app) | [`callusta-backoffice/`](callusta-backoffice) |

Both use the same Supabase database, where row-level security decides what each account can see.

### How a fleet job works

1. The driver reports the problem from the mobile app.
2. A nearby mechanic or tow company responds with a price range.
3. The fleet manager approves the range **before** anyone sets off.
4. The mechanic inspects the truck and gives a firm price, which the fleet approves too.
5. The repair is done, and the approvals stay on record.

## Web app

**Live:** https://call-usta-backoffice.callusta.workers.dev

| Account | What they can do on the web |
|---|---|
| Fleet manager | Manage trucks and depots, assign drivers, approve or decline prices, see spending |
| Driver, mechanic, tow company | See an overview of their own jobs and account |
| Support | Review fleet applications |
| Admin | Review applications, manage users and roles |

The live map currently works with demo data only; real truck locations are not connected yet.

[See the web screenshots](callusta-backoffice/README.md#screenshots)

## Mobile app

The Expo / React Native app is where drivers ask for help and providers take jobs: request a repair or tow, compare the price, follow the mechanic, chat and get a receipt.

_Download link: coming soon._

[See the app screenshots](callusta-app/README.md#screenshots)

## Project structure

```text
CALL_USTA/
├── AGENTS.md              Rules every coding agent reads first
├── .claude/agents/        The five agent roles: researcher, coder, tester, reviewer, integrator
├── callusta-app/          Mobile app (Expo, React Native)
├── callusta-backoffice/   Web app (Next.js) and the shared database
│   ├── src/               Pages, server actions, data access and the AI agents
│   └── supabase/          Migrations and database tests
├── e2e/                   Whole-system test: both apps against one database
├── docs/
│   ├── agents/            How the agents hand work to each other (PROTOCOL.md)
│   ├── superpowers/       Specs (what to build) and plans (step by step)
│   ├── adr/               Architecture decisions
│   └── STATUS.md          What is done, what is left, how to do it
└── .github/workflows/     CI, migrations, backups and keep-alive
```

## Getting started

You need Node.js 22 or newer. Both apps start in **demo mode** when no Supabase keys are set: sample data in memory, reset on restart, not shared between the two apps.

```bash
cd callusta-backoffice && npm ci && npm run dev     # http://localhost:3000
cd callusta-app && npm ci && npx expo run:android   # the map needs a native build, not Expo Go
```

| Where | Login (password `demo1234`) |
|---|---|
| Web, large fleet | `marmara@demo.callusta` |
| Web, small fleet | `manager@demo.callusta` |
| App, driver | `driver@demo.callusta` |
| App, fleet driver | `fleet@demo.callusta` |
| App, usta | `mechanic@demo.callusta` |
| App, towing company | `tow@demo.callusta` |

For real accounts, copy `.env.example` in each app and fill in the Supabase values. Google sign-in needs a native build (not Expo Go) whose signing key (SHA-1) is registered in the Google Cloud project as an Android client for `com.callusta.app`; on iOS, switch on "Skip nonce checks" for Google in Supabase. The AI assistant also needs `AGENTS_ENABLED=true` and an OpenAI or Groq key on the server.

Settings, tests and deployment are covered in the [web README](callusta-backoffice/README.md) and the [mobile README](callusta-app/README.md).

## Tests

| What | Command |
|---|---|
| App logic | `cd callusta-app && npm test` |
| Web and AI logic | `cd callusta-backoffice && npm test` |
| Database rules | `cd callusta-backoffice && supabase test db` (needs Docker) |
| Whole system | `cd e2e && npm ci && npx playwright install chromium && npm test` |

The whole-system test builds the real app and website and runs them against one database with the real migrations. A driver, an usta, a towing company and a fleet manager each use their own browser. The map, the AI provider and the login server are stand-ins, so it needs no keys and no internet after the install. It does not cover a real phone, push notifications or Google's own account picker.

CI runs all four on every pull request, plus lint, type checks, the production build, `npm audit` and a secret scan.

## Not built yet

Online payment, driver licence and usta certificate (MYK) checks, and live truck positions for real fleets.

## Technology

| Area | Tools |
|---|---|
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS, MapLibre |
| Mobile | Expo 58, React Native, TypeScript |
| Database and sign-in | Supabase (Postgres, Auth, row-level security) |
| Hosting | Cloudflare Workers |
| Checks | GitHub Actions: lint, types, tests, builds, database tests, secret scanning |
