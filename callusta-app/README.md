# Usta Çağır mobile app

<img src="assets/icon.png" alt="Usta Çağır app icon" width="96">

The Expo / React Native app for drivers, mechanics and tow companies. Fleet managers and staff use the [web app](../callusta-backoffice).

## Screenshots

| Welcome | Firm price | Fleet approval |
|---|---|---|
| ![Welcome](docs/screenshots/01-welcome.png) | ![Firm price](docs/screenshots/02-firm-price.png) | ![Fleet approval](docs/screenshots/03-fleet-approval.png) |
| **Receipt and rating** | **Repair history** | **Mechanic dashboard** |
| ![Receipt and rating](docs/screenshots/04-receipt.png) | ![Repair history](docs/screenshots/05-repair-history.png) | ![Mechanic dashboard](docs/screenshots/06-mechanic-dashboard.png) |

Taken in demo mode, in a browser at phone size. All names, companies and prices are made up.

## Run it

```bash
npm install
npx expo start
```

Features with native code (maps, Google sign-in) need a development build; they do not run in Expo Go.

## Settings

Set these in `.env.local`. Without the Supabase values the app runs in demo mode with made-up data.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Database and sign-in |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google sign-in |
| `EXPO_PUBLIC_AGENTS_ENABLED`, `EXPO_PUBLIC_AGENTS_URL` | AI assistant |

`EXPO_PUBLIC_` values are included in the app and visible to anyone. Never put a secret in one.

## Structure

- `src/screens/` – one file per screen
- `src/components/` – shared interface parts
- `src/data/` – demo and Supabase data access
- `src/lib/` – sign-in, location, push notifications, money
- `src/i18n/` – translations

## Check

```bash
npm run typecheck
```
