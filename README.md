# Usta Çağır (Call Usta)

On-demand roadside repair and towing for truck drivers, ustas (mechanics),
towing companies and fleets in Türkiye. Pilot corridor: Tuzla – Gebze –
Dilovası – İzmit.

**Live website:** https://call-usta-backoffice.callusta.workers.dev (built from
Aymen's branch; this repository's latest changes are not on it yet).

**Status, what is left and how to do it:** [docs/STATUS.md](docs/STATUS.md)

## How it works

1. The driver asks for help by tapping, or by describing the breakdown to the
   AI assistant in Turkish, English, Arabic, Russian or Farsi.
2. An usta nearby takes the job and gives a price range before setting off.
3. The driver approves it. For a company truck, the fleet manager approves it
   on the web.
4. The usta gives a final price on site, which is approved the same way.
5. The driver pays in cash, or the fleet is billed.

## Structure

- **`callusta-app/`**: phone app for drivers, ustas and towing companies (Expo / React Native)
- **`callusta-backoffice/`**: landing page, fleet dashboard, AI and push API (Next.js), and the database (`supabase/`)
- **`docs/`**: decisions (`adr/`), specs and plans (`superpowers/`), threat model, runbook
- **`AGENTS.md`**, **`.claude/agents/`**: how coding agents work in this repo

## Run it

Both apps start in **demo mode** when no Supabase keys are set: sample data in
memory, reset on restart, not shared between the two apps.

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

For real accounts, copy `.env.example` in each app and fill in the Supabase
values. Google sign-in needs a native build (not Expo Go) whose signing key
(SHA-1) is registered in the Google Cloud project as an Android client for
`com.callusta.app`; on iOS, switch on "Skip nonce checks" for Google in Supabase.
The AI assistant also needs `AGENTS_ENABLED=true` and an OpenAI or Groq
key on the server.

## Tests

| What | Command |
|---|---|
| App logic | `cd callusta-app && npm test` |
| Web and AI logic | `cd callusta-backoffice && npm test` |
| Database rules | `cd callusta-backoffice && supabase test db` (needs Docker) |
| Whole system | `cd e2e && npm ci && npx playwright install chromium && npm test` |

The whole-system test builds the real app and website and runs them against one
database with the real migrations. A driver, an usta, a towing company and a
fleet manager each use their own browser. The map, the AI provider and the login
server are stand-ins, so it needs no keys and no internet after the install.
It does not cover a real phone, push notifications, photo upload or Google's own
account picker.

CI runs all four on every pull request, plus lint, type checks, the production
build, `npm audit` and a secret scan.

## Not built yet

Online payment, driver licence and usta certificate (MYK) checks, and live truck
positions for real fleets.
