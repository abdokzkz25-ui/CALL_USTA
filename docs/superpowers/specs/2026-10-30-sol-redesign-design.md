# Sol redesign: moving the chosen design into the mobile app

**Date:** 2026-10-30
**Visual spec:** `docs/design/explorations/sol/index.html` (open it in a browser, it's clickable). The rationale and RN mapping are in `docs/design/explorations/sol/NOTES.md`, rounds 1–4. Round 4 overrides round 3 wherever they conflict.
**Scope:** `callusta-app/` only. The back office already got its matching changes: no self-serve fleet signup, and a "request a fleet account" form.

## Why

The current app works but reads as a long, unordered scroll. On the driver home, the problem chips sit *below* the big help button. The headers are crowded and the welcome screen has a dead gap. The product owner compared two concepts (Sol: map-first + bottom sheet; Astra: guided steps). They picked **Sol** because it's "designed well and beautiful to watch", and asked for it to become the real app.

## Goals

- Bring the app's look and structure up to the Sol mockup, keeping the palette (`src/theme.ts` colours unchanged).
- Welcome screen:
  - Animated logo intro (pin drop, ring draw + sweep, wrench pop, letter-by-letter wordmark, a truck on a plain road).
  - **Two** role tiles, Sürücü and Usta.
  - Picking Usta reveals "Ne hizmet veriyorsunuz?" with three choices: Sadece tamir / Sadece çekici / Tamir + çekici.
  - The map scene reacts to the selection, and a "Devam et — … olarak" CTA enables only when the choice is complete.
- Driver home in the right order on a map + bottom sheet: location ✓ → what's wrong (8 tiles) → can it move → photo/voice → pinned "Yardım iste" CTA, disabled until the required choices are made.
- The same map + sheet shell for matching / price-range approval, tracking and the firm quote.
- New login (phone first), OTP and profile screens in the Sol style.
- Mechanic dashboard in the Sol style.
- Every new string in all 5 languages (tr, en, ar, ru, fa), with RTL for ar/fa.
- Reduced motion respected everywhere: show the final frame, run no loops.

## Non-goals (for this project)

- The six "other improvements" cards (rating screen, offline/SMS fallback, night mode, notification styles, no-usta-found, driving lock). Each is a later, separate request.
- Real phone OTP / SMS. The app is in demo mode. The OTP screen accepts the demo code shown on screen, the way demo login accepts any email today.
- Any change to job rules, prices, approvals or the repository/data layer. This is presentation only. If a layout seems to need a rule change, stop and ask.
- The fleet manager experience: that's the web back office. The app has no fleet role.
- New native dependencies (see Constraints).

## Anti-goals (would make this a failure even if it "works")

- Breaking Expo Go. The demo must still run by scanning the QR code.
- Changing what a request *is*. The current HomeScreen sends a truck that can't move into tow paths and clears the diagnosis category. The new layout keeps that behaviour exactly; only the order and look change.
- Losing translations or RTL that work today.
- Specific place names as branding on the welcome screen. The app launches everywhere: no "Tuzla–Gebze–İzmit" pilot chip, and no "7/24" claim (support isn't 24/7).

## Constraints

- **Animation stack:** plain React Native `Animated` + `react-native-svg`. Both are already used, see `src/components/Motion.tsx`, which exists precisely so nothing extra is needed in Expo Go. **No** reanimated, gesture-handler, gorhom bottom sheet or Lottie, despite NOTES.md suggesting them. *(Builder's call, recorded here: NOTES.md is advisory on libraries.)*
- **Bottom sheet:** a fixed panel over the map with a grabber. It isn't draggable in this project; dragging and snap points can come later if wanted.
- **Maps:** keep `react-native-maps` as today (`DemoMap.tsx`, HomeScreen). The illustrated welcome-scene map is an SVG drawing, not a live map.
- **Fonts:** the mockup uses Archivo + IBM Plex. Adding fonts is allowed only through `expo-font` / `@expo-google-fonts/*`, which work in Expo Go. If that proves troublesome, use the system font and record it.
- **Roles:** "Sadece çekici" → `towing_company`, and "Tamir + çekici" → `mechanic` with `offers_towing = true`. The mechanic signup already has this toggle; the welcome choice should preselect it. "Sadece tamir" → `mechanic` with `offers_towing = false`.
- **Type safety:** every dictionary is typed against `en`, so a missing translation must stay a compile error.

## Delivery order (each phase ends with the app running in Expo Go and checked on the emulator)

1. **Design system:** buttons (primary / secondary / ghost / destructive, sizes, disabled, loading), selection tiles, chips, cards and inputs in `components/ui.tsx`, matching the mockup's design-system strip.
2. **Welcome:** intro animation, two tiles, Usta service question, reactive scenes, CTA, and the role passed on to Auth.
3. **Driver home:** map + sheet in the new order.
4. **Job flow screens:** matching / range approval, tracking, firm quote on the same shell.
5. **Auth:** login (phone first, email secondary), OTP, profile/sign-up.
6. **Mechanic and tow dashboards.**

The product owner can stop after any phase and still have a working app.

## Decisions from the builder check (author's calls, flagged for the product owner)

1. **Driver home order and gating keep today's rules.** "Can it move?" is asked *before* the category, because an immobile truck goes down the tow path and skips diagnosis. The category stays optional. Only the *look* changes: map + sheet, tiles instead of chips, the CTA pinned at the bottom. The CTA's enabled state follows exactly today's conditions. This deviates from the mockup's order (category first) on purpose, so no request rule changes.
2. **Phone-first login is cosmetic in demo mode.** Any phone number plus the on-screen demo code signs in as a demo account for the chosen role, the same way any email works today. Email/password stays as the secondary "E-posta ile giriş" path, and Forgot/Reset password stay. There are no changes to `lib/demoAuth` or `ProfileRow`.
3. **Sign-up restyles the existing fields only.** The fields today are employment type, fleet name/DOT, vehicle, invite token, mechanic service fields and towing fields. The vehicle/plate field gets the TR-plate look. A KVKK consent checkbox is added as UI-only and required to submit, because it isn't stored in demo mode. No new stored fields: no certificate upload and no radius slider unless one already exists.
4. **"Dashboards" phase = MechanicDashboardScreen + TowingCompanyDashboardScreen only.** MechanicJobScreen and TowingJobScreen get the new design-system components, but no restructure. The mockup's ±₺250 range stepper is new behaviour, so it's out of scope.
5. **Photo/voice slot = keep today's photo + video.** No voice recording, because it would need expo-audio, a new dependency.
6. **Matching, Quote and Tracking stay separate routes.** They share a visual shell component, so navigation, demo-menu entries and edge-case jumps are unchanged.

## Left to the builder

- Exact component breakdown and file layout.
- How faithfully to copy each animation's timing. Aim for the mockup's feel, not frame-perfect.
- Wording of new strings in languages other than tr/en, which should be natural, not literal.
