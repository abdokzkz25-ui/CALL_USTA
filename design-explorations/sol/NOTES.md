# Team Sol: Map-first + bottom sheet

## Concept
- The map fills the screen on every live screen. The driver always sees where the truck is and who is coming.
- One draggable bottom sheet holds the whole flow, and its content changes with the job state: request, matching, tracking, quote. Only the sheet changes; the map stays put.
- The flow is ordered and works with one thumb. The one primary action is pinned at the bottom of the sheet, under the thumb.

## Key structural changes vs current
1. **Driver home order is reversed to the logical order.** Location ✓ → What's wrong? (4×2 category grid, visible without scrolling) → Can it move? (+ tow choice if not) → optional details → sticky **Yardım iste** CTA. The CTA stays disabled until the 2 required steps are done, and a summary line ("Fren · araç duruyor") confirms the choices. The giant SOS circle with rings is removed.
2. **Header is now floating map controls.** Menu, history and language chip sit at 48px. The tagline and centred wordmark are gone. "6 usta yakında · ~12 dk" and re-centre are pinned at the sheet edge.
3. **Matching, tracking, quote and Usta dashboard all use the same map + sheet.** The sheet header carries a progress bar (Talep → Usta → Fiyat → Yolda). Fleet drivers see a "Filo onayı bekleniyor" card instead of approve/decline.
4. **Information hierarchy follows the driver's question.** The price range is the largest element on the matching screen, and the ETA (48px) is the largest on tracking. The quote is itemised (parts / labour / travel / VAT), with a bar showing where the firm price falls in the approved range.
5. **Welcome screen has no empty gap.** The pilot corridor map sits on top with the logo card, and the full 5-language switcher is visible at first glance. Role rows sit in the sheet, with Driver emphasised. RTL works for AR/FA.
6. **New visual language, same palette.** Typography is now Archivo (display, tabular numbers) + IBM Plex Sans/Mono (plates and codes). The primary button is solid accent with a 3px accentDark "press edge"; there are no gradients, glass effects or heavy ink outlines. Corner radius is 12–18 instead of pills. Touch targets are ≥44px (CTAs 56–60px). Spacing is on a 4px grid. Red is used only for errors and destructive actions.

## Research sources borrowed from
- Uber Base design system: the bottom sheet anatomy (grabber, sheet header, sticky action) via the community replica https://github.com/go-cristian/uber-base, plus https://www.uber.com/blog/introducing-base-web/
- gorhom/react-native-bottom-sheet (snap points, modal and non-modal): https://gorhom.dev/react-native-bottom-sheet/. This is the proposed implementation primitive. Its 2 snap points (half/full) are mirrored in the mockup by tapping the grabber.
- Snap behaviour where the sheet goes to the next snap point by drag direction, not the nearest one, as in Google Maps / M3: https://github.com/megaarmos/vue-spring-bottom-sheet/issues/27
- HONK roadside flow: short structured input → nearby providers → confirmation with ETA → live GPS tracking. Sources: https://www.honkforhelp.com/towing/pennsylvania/reading and https://support.clearcover.com/hc/en-us/articles/360035327753-Getting-roadside-assistance
- Uber-clone RN reference apps (map + sheet + price card layout): https://github.com/RohitCodeHub/uber-app and https://github.com/dyslex7c/uber-clone
- gluestack-ui (Button/Card size + variant API, used as the model for our button variants and L/M/S sizes): https://gluestack.io/ui/docs/components/card
- Turkish market check: "Götür Beni" tow app (https://mobidictum.com/tr/cekici-uygulamasi-gotur-beni/). No dominant truck-specific "yol yardım" app was found, so there is no local pattern to conform to.

## What implementing it in the RN app would touch
- **Dependencies:** `@gorhom/bottom-sheet` (+ reanimated / gesture-handler, likely already present in Expo). The existing map component becomes a full-screen background.
- **New shared components:** `MapStage` (full-bleed map + floating controls slot), `FlowSheet` (sheet + sticky footer), `StepItem`, `CategoryGrid`, `Segmented`, `PriceRangeCard`, `ProgressSteps`, and a `Button` with variants primary/dark/secondary/ghost/danger and sizes L/M/S.
- **theme.ts:** the palette is unchanged. Add the type scale (Archivo + IBM Plex via `expo-font`), radii 12/14/18/26, a spacing scale and a float shadow.
- **Screens:**
  - `HomeScreen.tsx` gets a full rewrite of the layout. The state logic (location, category, mobility, tow choice, attachments) can stay.
  - `MatchingScreen.tsx`, `TrackingScreen.tsx` and `QuoteScreen.tsx` get their content moved into the sheet. They could become one `JobScreen` with state-driven sheet content, which would also simplify navigation.
  - `MechanicDashboardScreen.tsx` gets the map + job pins, the availability switch in the floating header, and a timed offer card with a ±₺250 range stepper.
  - `WelcomeScreen.tsx` gets the corridor map and the 5-language segmented control. The same treatment applies to `TowingCompanyDashboardScreen.tsx`.
- **i18n:** new short keys (step labels, summary line, "6 usta yakında"). Check that the sheet layout renders correctly in RTL (`I18nManager`) for AR/FA.

---

## Round 2: additions (after Sol was chosen)

### 00 · Splash intro + animated logo (also plays on 01 Welcome)
- The logo is now **inline SVG** built from `callusta-backoffice/public/brand/usta-cagir-mark.svg`, recoloured to palette ink and accent. Each part animates separately, in about 1.5 s and all ease-out:
  1. The pin drops in with a soft bounce, and its ground shadow grows with it.
  2. The cab scales in.
  3. The green "help is here" ring draws itself, then keeps a slow highlight sweep running.
  4. The wrench tip pops in.
  5. "Usta Çağır" appears letter by letter, 45 ms apart.
- At 1.2 s the dotted Tuzla → İzmit route draws (masked stroke) while a truck chip travels along it.
- On 00, the card then lifts and shrinks into its welcome position and the role sheet slides up. The splash becomes screen 01 with no hard cut. Total time is about 2.7 s, with no spinning.
- **Reduced motion:** with `prefers-reduced-motion`, everything shows its final state, the truck sits at İzmit and the sweep stops. "Tekrar oynat" replays both phones.
- **In React Native:**
  - Use `react-native-svg` for the mark; each part becomes an `Animated` `G`/`Path`.
  - Use `react-native-reanimated` v3 for the timing:
    - pin and wrench: `withSequence(withSpring…)`
    - ring draw: animated `strokeDashoffset` via `useAnimatedProps`
    - letters: staggered `withDelay`
    - truck: interpolate along the route path (`svg-path-properties` for `getPointAtLength`)
    - reduced motion: `useReducedMotion()`
  - Hand off to the welcome screen with a Reanimated shared-element-style layout transition, or keep the splash and welcome as one screen.
  - Alternative: export the same timeline as a **Lottie** JSON (`lottie-react-native`). It is simpler to tune with a designer, but the parts are harder to theme. Keep the native splash (`expo-splash-screen`) static on the final frame so there is no flash.

### 07–09 · Auth (same map backdrop + sheet)
- **07 Giriş:**
  - Phone first: `TR +90` prefix, the number auto-formats to `5xx xxx xx xx`, and an inline error shows if it doesn't start with 5. "Kod gönder" shows a loading state.
  - "E-posta ile giriş" is secondary.
  - The role chosen on Welcome is shown as a chip with "Değiştir".
- **08 SMS kodu:**
  - 6 boxes with a caret and auto-advance, then auto-verify on the 6th digit. A thumb keypad sits at the bottom, and `autocomplete="one-time-code"` is set.
  - A wrong code turns the boxes red with a shake and shows "Kod hatalı. 2 deneme hakkınız kaldı."
  - The "Tekrar gönder 0:42" countdown ends in a resend link. Demo code: 482915.
- **09 Kayıt:**
  - Sürücü/Usta tabs.
  - Driver: TR-plate-styled input that auto-formats and validates provinces 01–81, plus a "Filo şoförüyüm" switch that reveals the invite code field.
  - Usta: service chips, a radius slider (5–60 km), on-site yes/no, and a certificate upload.
  - The required KVKK checkbox sits in the sticky footer; the create button stays disabled until it is checked, then shows a loading state.
- **RN touch points:** `AuthScreen.tsx` splits into Phone / Otp / Profile steps that share `FlowSheet`. OTP needs SMS autofill (Android SMS Retriever, iOS `textContentType="oneTimeCode"`). The plate mask can be a small formatter that lives in the existing auth form.

### Önerilen diğer iyileştirmeler (bottom of page)
1. Job-complete + rating sheet: stars and quick tags.
2. Offline / no signal on the highway: the request is queued on the device, with an SMS fallback.
3. Night mode: the same palette inverted (ink background, paper text, accent CTA).
4. Lock-screen notifications: live ETA and one-tap quote approval.
5. "No usta found" fallback: widen the radius, call a tow, or get notified.
6. Driving-safety lock: typing is blocked above 10 km/h; voice note and 112 stay available.

---

## Round 3: Welcome role tiles + reactive map scenes (01, mirrored in 00)

### Role picker
- The stacked role rows are replaced by **3 side-by-side tiles**, each about 114×120 px: icon tile on top, short label, one-line subtitle.
  - Selected tile: accent 2px border, ink icon tile and an accent check badge.
- Tapping a tile **selects** the role; it does not navigate. The primary button below then enables and reads "Devam et — Sürücü olarak" (or Usta / Çekici firması). Before any selection it is disabled and reads "Bir rol seçin". It hands the chosen role to the 07 login chip.
- Tiles, captions and the button translate with the EN/AR/RU/FA switcher. Arabic and Farsi mirror the tile order and the arrow.
- The "Filo mu yönetiyorsunuz?" line is kept.

### Map scenes
The intro is unchanged. Selecting a role does the following:
- The logo card shrinks to the top-left (0.45 s).
- The map gets a paper wash.
- The Tuzla→İzmit intro route fades out.
- The role's scene cross-fades in (400 ms).
- The "pilot bölge" pill becomes a live scene caption.

| Role | Scene (loop) |
|---|---|
| **Sürücü** | A semi-truck sits on the TEM with hazard lights blinking and a warning triangle behind it. A radar pulse spreads out, the 4 usta pins light up one by one, and a route draws from the nearest usta with a "4 dk" tag. 6 s loop. |
| **Usta** | The "USTA ATÖLYESİ" workshop's roller door rolls up. A service van with a beacon drives out onto the D-100, up the Gebze exit and onto the TEM to a smoking broken-down truck, and a "+₺1.800" job badge pops. 6.5 s loop. |
| **Çekici** | The "ÇEKİCİ MERKEZİ" HQ has a fenced yard with 3 tow trucks. They dispatch at staggered times along TEM-west, D-100 and TEM-east to pulsing breakdown pins, and the live counter shows "3 çekici sahada · canlı". 7.5 s loop. |

- **Reduced motion:** with `prefers-reduced-motion`, each scene shows a static key frame (pins lit, route drawn, van parked mid-route, badge shown, trucks deployed).
- **Preview links** for review: `?role=0|1|2`, `&lang=en|ar|…`. `&tick=timer` drives movement with timers instead of rAF; it exists only for headless screenshots.

### React Native mapping
- **Option A (recommended): `react-native-svg` + `react-native-reanimated` v3.**
  - Each scene is a component over the map. The welcome screen keeps `role` state and cross-fades with `withTiming(400)`.
  - Loops: `withRepeat(withSequence(...))` for hazards, radar (scale + opacity) and pin lighting (staggered with `withDelay`). Route draw is animated `strokeDashoffset` via `useAnimatedProps`.
  - Vehicles move along routes by precomputing path points with `svg-path-properties` and interpolating `translate`/`rotate` from a shared progress value.
  - The tow counter is a derived value. Reduced motion uses `useReducedMotion()` to jump to the key frame.
  - Runs on the UI thread and stays themeable and translatable.
- **Option B: one Lottie per scene** (`lottie-react-native`, 3 JSON files exported from After Effects).
  - Easier for a motion designer to polish. Text such as the caption chip and badge stays native, overlaid on the animation.
  - Downsides: larger bundle, harder to recolour or keep in sync with real map data later.
- **Real-map future:** the same scene logic can drive `react-native-maps` markers and polylines, with the illustrated SVG kept as an offline fallback.

---

## Round 4: Launch everywhere, 2 roles, usta service type (supersedes Round 3 role/scene details)

- **No corridor branding on 00/01.** The map's place names and road shields (Tuzla, Gebze, İzmit, Dilovası, Darıca, O-4 TEM, D-100) now live in a separate `#labels` layer. Screens 02+ use `#worldL` (map + labels) and keep their realistic example addresses; 00/01 use the label-free `#world`.
  - The intro route is a generic dotted highway with the truck and no city dots.
  - The chip now reads "Türkiye genelinde yol yardımı".
  - The subtitle no longer claims 7/24: "Yolda kaldığınızda en yakın usta bir dokunuşla."
- **Two role tiles only: Sürücü and Usta.** The fleet / logistics company is not an app role; it lives in the web back office, with accounts created by staff. The footer link reads "Filo yöneticisi misiniz? Filo paneli web'de — hesap talep edin".
- **Usta sub-question.** Selecting Usta expands "Ne hizmet veriyorsunuz?" inline (grid-rows transition), with three options: Sadece tamir · Sadece çekici · Tamir + çekici.
  - The sheet snaps up about 46 px so everything fits, and the caption chip hides while it is open.
  - **CTA gating:** the button is disabled until the driver tile is picked, or Usta plus a service type. Its label follows the choice: "Devam et — Sürücü / Usta / Çekici / Usta + çekici olarak".
- **Scenes:**
  - **Sürücü:** unchanged.
  - **Usta · tamir:** workshop and service van.
  - **Usta · çekici:** the tow truck leaves its garage, hooks the broken-down truck (green check) and tows it away with the front lifted, then "+₺2.400" pops.
  - **Usta · tamir + çekici:** the workshop sends the van to one breakdown and a tow truck to another.
  - The tow-company depot scene ("3 çekici sahada") is removed.
  - **Reduced motion:** each scene shows a still frame (`data-still-t`); the tow scene's still is the hook moment.
- **Translations:** all new strings are translated to EN/AR/RU/FA, with right-to-left for Arabic and Farsi.
- **Preview links:** `?role=0|1&svc=fix|tow|both&lang=…`.

### Mapping to the RN app's data
| Welcome choice | Account created |
|---|---|
| Sürücü | driver profile |
| Usta → Sadece tamir | `mechanic` (`offers_towing=false`) |
| Usta → Sadece çekici | `towing_company` profile (the existing separate tow profile) |
| Usta → Tamir + çekici | `mechanic` with `offers_towing=true` |
| Fleet manager | none in the app; staff creates the account in the web back office |

- **RN implementation:** same as Round 3.
  - react-native-svg + Reanimated. The service picker is a `SegmentedControl` revealed with Reanimated `Layout` / `FadeIn` (or `LayoutAnimation`). The sheet snap is a gorhom snap-point change.
  - Or one Lottie per scene: 4 files (driver, repair, tow, repair+tow).

## Implemented in app (Phase 1–2)

Recovered from the implementation ledger on 2026-10-30: Sol fonts and
button/card/selection primitives, the animated Welcome logo and four map
scenes, two role tiles, the Usta service question, five-language copy and
Auth role/towing preselection are implemented. Tasks 1–5 were recorded as
checked by the previous session. The final Task 6 emulator regression sweep
has no completion entry and remains outstanding.

The approved implementation uses React Native Animated and react-native-svg,
without Reanimated, Lottie or draggable sheets. Vehicles use sampled path
points; the workshop shutter and badge animations are simplified for Expo Go.

## Driver home continuation (Phase 3)

The home layout now uses a map background, floating controls, a fixed cream
sheet, eight category tiles and a pinned help button. Mobility stays before
diagnosis and diagnosis stays optional, as required by the approved spec.
GPS and tow-destination validation still use the existing request handler.
Existing translations and the language control are retained.

TypeScript, the Welcome-choice checks and an Android production export with
Hermes bytecode pass. Native visual verification
is outstanding; see `docs/superpowers/plans/2026-10-30-sol-phase3-driver-home.md`
for the recovered state, verification limits and next phase.
