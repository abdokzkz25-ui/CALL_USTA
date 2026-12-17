# Sol Phase 3 — Driver home continuation

Continues the approved `../specs/2026-10-30-sol-redesign-design.md`.
Visual reference: `docs/design/explorations/sol/index.html`, screen 02.

## Recovered stopping point

The Phase 1–2 ledger records Tasks 1–5 complete. Task 6 has no completion
entry: final five-language/emulator regression checks and the handoff note
were still outstanding. These checks must not be assumed complete.

## Changes made

- [x] Keep the existing location, attachment, mobility and dispatch handlers.
- [x] Replace the circular SOS layout with a map background and fixed sheet.
- [x] Keep history, settings and the existing language control above the map.
- [x] Keep mobility before diagnosis; show tow choices for immobile trucks.
- [x] Show eight diagnosis tiles with distinct outline icons.
- [x] Pin the request summary, help button and explanatory note below the scroll.
- [x] Keep optional description, photo/video and blocking-traffic controls.
- [x] Account for the sheet in map padding so the driver pin stays visible.
- [x] Reuse translated strings, mirror controls and tiles in RTL, and add
      keyboard avoidance for the expanded details and tow destination fields.
- [x] TypeScript check and existing Welcome-choice checks pass.
- [x] Android production export with Hermes bytecode passes (1169 modules).
- [x] Compared all eight location, attachment, mobility and request handlers
      with HEAD using the TypeScript parser: no changes to their bodies.
- [ ] Visual check on Android/iOS, including small screens, RU, AR/FA,
      destination keyboard, manual pin placement and repeated submissions.
- [ ] Complete Phase 1–2 Task 6 emulator regression checks.

## Decisions

The help button stays actionable with an unset location or missing tow-only
destination so the existing handler can explain what is missing. Category
selection remains optional. This follows the approved spec's builder
decisions rather than the mockup's stricter gating.

The sheet is fixed, as the approved spec requires. No new dependencies,
request rules or repository changes were introduced. Placeholder microphone
and scheduling affordances without handlers were removed from this layout.

## Verification limits

The in-app browser rejected the local `file://` preview. The design was read
from its HTML/CSS and notes; no rendered comparison is claimed. No Android
emulator was present in the app inventory, and ADB could not start its daemon.
The native visual checks above remain open. Implementation initially remained
uncommitted. The owner subsequently requested focused commits and a push to
`origin/Aymen-USTA`, leaving pull-request creation to them.

The first Hermes export failed because its temporary bytecode file could
not be written in the sandbox's default temporary directory. Retrying with
TEMP/TMP inside the workspace passed. Both JavaScript-only and Hermes
exports, plus logs, are retained in the ignored
`callusta-app/dist/sol-phase3-verification/` directory. The Hermes bundle is
build verification, not a claim that an APK or native visual check passed.

Pre-push verification also passed the back-office ESLint check and Next.js
production build, including TypeScript and all 11 generated pages. The build
reports the existing unset `metadataBase` warning. No Expo server is running.

## Next implementation phase

Phase 4: shared map/sheet presentation for Matching, Tracking and Quote,
preserving their separate routes and existing approval rules. Then Phase 5
Auth, followed by Phase 6 mechanic/towing dashboards.
