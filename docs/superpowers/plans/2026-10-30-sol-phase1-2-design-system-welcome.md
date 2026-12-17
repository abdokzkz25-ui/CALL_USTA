# Sol Redesign: Phase 1 (Design System) + Phase 2 (Welcome) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the Expo app the Sol design system, and replace the Welcome screen with the Sol welcome:
- animated logo intro
- two role tiles
- the Usta service question
- map scenes that react to the selected role
- a gated "Devam et" button

**Architecture:**
- **Shared components:** the design-system primitives live in `src/components/ui.tsx`. The existing `PrimaryButton`/`OutlineButton` become thin wrappers over the new `Button`, so every screen picks up the new button look in Phase 1 without being touched.
- **Welcome pieces:** two self-contained SVG components (`AnimatedMark`, `WelcomeScene`) and one pure logic module (`welcomeChoice.ts`) that maps the selection to Auth route params.
- **Animation:** RN `Animated` + `react-native-svg` only, following the existing `src/components/Motion.tsx` pattern.

**Tech Stack:** Expo SDK 58, React Native 0.88, TypeScript strict, react-native-svg 15, `@expo-google-fonts/archivo` + `@expo-google-fonts/ibm-plex-sans` + `@expo-google-fonts/ibm-plex-mono` (JS-only; they work in Expo Go through `expo-font`).

**Spec:** `docs/superpowers/specs/2026-10-30-sol-redesign-design.md` (approved). Visual source of truth: `docs/design/explorations/sol/index.html`. Open it in a browser and read the source sections cited per task.

## Global Constraints

- Colours: `src/theme.ts` values unchanged. Add only `signal: '#1f9d63'` and `danger: '#c4321f'` (the mockup's `--signal` / `--danger`).
- No reanimated, gesture-handler, gorhom bottom sheet or Lottie. No new native modules. The app must keep running in Expo Go.
- Every new string goes in all 5 dictionaries (`src/i18n/{tr,en,ar,ru,fa}.ts`). Dictionaries are typed against `en`, so a missing key must be a compile error.
- RTL: when `isRTL`, mirror horizontal layouts the way `WelcomeScreen` does today (`row-reverse`, `textAlign: 'right'`).
- Reduced motion: read the module-level flag from `Motion.tsx` and export a getter `isReduceMotion(): boolean`. When it's on, render each animation's final frame and start no loops.
- Welcome copy: no place names, no "pilot" chip, no "7/24".
- Presentation only. No changes to job rules, `src/data/*` or `src/lib/demoAuth*`.
- Do **not** `git commit`. The repo owner commits manually; leave changes in the working tree. Note that `ui.tsx`, `HomeScreen.tsx` and `MechanicDashboardScreen.tsx` already have uncommitted edits (the LangButton), which must be kept.
- Read https://docs.expo.dev/versions/v57.0.0/ (per `callusta-app/AGENTS.md`) before touching Expo APIs (`expo-font`, `expo-splash-screen`).

Text inputs (`TextField`, plate input) are part of the design system, but they move to the Phase 5 (Auth) plan, where they're first used.

## Review Focus

- **Long translations:** RU/AR labels can be much longer than TR. Role tiles and the 3-option service control must wrap to 2 lines, not truncate or overflow, at a 360pt-wide screen.
- **Switching roles quickly:** tapping Sürücü → Usta → Sürücü fast must leave exactly one scene visible, with no stacked loops and no stale CTA label. Tested in Task 5 step 4.
- **Coming back from Auth:** after "Devam et" → Auth → back, the Welcome screen must still show the previous selection. It must not replay the full intro or fire a second navigation on one tap.
- **Fonts not loaded yet or failing:** the app must not crash or show invisible text. Fall back to the system font after `useFonts` resolves with an error.
- **"Sadece çekici" mapping:** it must open Auth as `towing_company`, never `mechanic`. "Tamir + çekici" must open `mechanic` with the towing toggle already set to yes. Tested in Task 3.

---

### Task 1: Tokens, fonts and `Button` / `Chip` / `Card` primitives

**Files:**
- Modify: `callusta-app/src/theme.ts`
- Modify: `callusta-app/src/components/ui.tsx`
- Modify: `callusta-app/src/components/Motion.tsx` (export `isReduceMotion`)
- Modify: `callusta-app/App.tsx` (font loading)
- Modify: `callusta-app/package.json` (via `npx expo install`)

**Interfaces:**
- Produces:
  - `colors.signal`, `colors.danger`
  - `fonts = { display: 'Archivo_800ExtraBold', displayBold: 'Archivo_700Bold', body: 'IBMPlexSans_400Regular', bodySemi: 'IBMPlexSans_600SemiBold', bodyBold: 'IBMPlexSans_700Bold', mono: 'IBMPlexMono_600SemiBold' }` exported from `theme.ts`
  - `shadow.float` (approximates `--float`)
  - `isReduceMotion(): boolean` from `Motion.tsx`
  - From `ui.tsx`:
    - `Button({ label, onPress, variant = 'primary', size = 'md', disabled, loading, icon, block }: { label: string; onPress?: () => void; variant?: 'primary'|'dark'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; disabled?: boolean; loading?: boolean; icon?: ReactNode; block?: boolean })`
    - `Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: ReactNode })`
  - `PrimaryButton` and `OutlineButton` keep their current props and become wrappers: `PrimaryButton` → `Button variant="primary" size="lg" block`, `OutlineButton` → `Button variant="secondary" size="lg" block` (children still allowed).

- [ ] **Step 1: Install the font packages**

Run: `cd callusta-app && npx expo install expo-font @expo-google-fonts/archivo @expo-google-fonts/ibm-plex-sans @expo-google-fonts/ibm-plex-mono`
Expected: `package.json` lists the three `@expo-google-fonts/*` packages, plus `expo-font` if it wasn't already a direct dependency.

- [ ] **Step 2: Load the fonts in `App.tsx`**

Call `useFonts` with the six faces named in `fonts`. Keep the native splash (`expo-splash-screen`, already installed) visible until fonts are loaded **or** errored, then render as today. On error, continue: components must read the font through `fonts.*`, and RN falls back to the system font when a family isn't registered.

- [ ] **Step 3: Implement `Button` and `Chip` in `ui.tsx`**

Port the values from mockup CSS lines 89–112:

| | Height | Radius | Text |
|---|---|---|---|
| `md` | 48 | 14 | 16 semibold |
| `lg` | 60 | 16 | 18 bold |
| `sm` | 44 | 12 | 14 |

- **Primary:** `accent` background, with a 3px `accentDark` bottom edge, drawn as `borderBottomWidth: 3`.
- **Dark:** `ink` background, 3px black bottom edge.
- **Secondary:** `panel` background, 1px `panelLine` border.
- **Ghost:** transparent, `accentDark` text.
- **Danger:** `paper` background, 1.5px `danger` border and `danger` text.
- **Disabled:** `canvas` background, `muted` text, no edge.
- **Loading:** an `ActivityIndicator` replaces the icon, and presses are blocked.
- **Pressed:** keep the existing `usePressScale`.

`Chip` is 44 high with radius 12 and a 1.5px `line` border. When selected it gets an `ink` background with `paper` text and no border. Restyle `Card` to radius 18 with a 1px `panelLine` border, keeping its props.

- [ ] **Step 4: Type-check**

Run: `cd callusta-app && npx tsc --noEmit`
Expected: no output, exit 0.

- [ ] **Step 5: Visual check on the emulator**

Run `npx expo start --android`. Open the driver home through the demo menu (scenario 1) and the Settings screen. Take a screenshot with `adb exec-out screencap -p > shot.png`.
Expected:
- The new primary button style shows on screens that use `PrimaryButton` (e.g. Quote / Payment via the demo menu).
- Text renders in Archivo / IBM Plex.
- Nothing is clipped.

### Task 2: `SelectTile` and `Segmented` primitives

**Files:**
- Modify: `callusta-app/src/components/ui.tsx`

**Interfaces:**
- Consumes: `fonts`, `colors`, `isReduceMotion` from Task 1.
- Produces:
  - `SelectTile({ icon, label, sub, selected, onPress, accessibilityLabel }: { icon: ReactNode; label: string; sub?: string; selected: boolean; onPress: () => void; accessibilityLabel?: string })`. Icon on top, label, optional 1–2 line sub. Selected: 2px `accent` border, and a 22px `accent` check badge at the top-right (top-left in RTL). Min height 112, radius 18, `paper` background, 1px `panelLine` border when unselected. `accessibilityRole="radio"` with `accessibilityState={{ selected }}`.
  - `Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string; icon?: ReactNode }[]; value: T | null; onChange: (v: T) => void })`. Equal-width options, each min height 56, radius 14. Unselected: `panel` background with a 1px `panelLine` border. Selected: `ink` background, `paper` text, and an `accent` icon (mockup `.seg`, CSS lines 119–122). Labels may wrap to 2 lines. `accessibilityRole="radiogroup"` on the container and `"radio"` on each option.

- [ ] **Step 1: Implement both components** with the props above, using RTL from `useI18n().isRTL` (`row-reverse`).

- [ ] **Step 2: Type-check**

Run: `cd callusta-app && npx tsc --noEmit`
Expected: exit 0. Task 4 renders these components; their visual check is Task 4 step 5.

### Task 3: Welcome choice logic and Auth preselect

**Files:**
- Create: `callusta-app/src/lib/welcomeChoice.ts`
- Create: `callusta-app/scripts/test-welcome-choice.mjs`
- Modify: `callusta-app/src/navigation/types.ts` (`Auth` params)
- Modify: `callusta-app/src/screens/AuthScreen.tsx:69` (initial `offersTowing`)

**Interfaces:**
- Produces:
  - `export type WelcomeRole = 'driver' | 'usta'`
  - `export type UstaService = 'repair' | 'tow' | 'both'`
  - `export type WelcomeScene = 'idle' | 'driver' | 'repair' | 'tow' | 'both'`
  - `export function sceneFor(role: WelcomeRole | null, service: UstaService | null): WelcomeScene`. When role is usta and service is null → `'repair'`, because the workshop scene shows while the question is open.
  - `export function authTarget(role: WelcomeRole | null, service: UstaService | null): { role: 'driver' | 'mechanic' | 'towing_company'; offersTowing?: boolean } | null`. Returns null when the choice is incomplete.
  - `export function ctaRoleKey(role, service): 'welcome.asDriver' | 'welcome.asRepair' | 'welcome.asTow' | 'welcome.asBoth' | null`
  - The `Auth` route params become `{ role: Role; inviteToken?: string; offersTowing?: boolean }`.
- `welcomeChoice.ts` must use only `import type` for anything from other files, because the test runs it through Node's type stripping.

- [ ] **Step 1: Write the failing test** `scripts/test-welcome-choice.mjs`

```js
import assert from 'node:assert/strict';
import { authTarget, sceneFor, ctaRoleKey } from '../src/lib/welcomeChoice.ts';

assert.equal(authTarget(null, null), null);
assert.equal(authTarget('usta', null), null);
assert.deepEqual(authTarget('driver', null), { role: 'driver' });
assert.deepEqual(authTarget('usta', 'repair'), { role: 'mechanic', offersTowing: false });
assert.deepEqual(authTarget('usta', 'tow'), { role: 'towing_company' });
assert.deepEqual(authTarget('usta', 'both'), { role: 'mechanic', offersTowing: true });
// a stale service must not leak into the driver path
assert.deepEqual(authTarget('driver', 'tow'), { role: 'driver' });

assert.equal(sceneFor(null, null), 'idle');
assert.equal(sceneFor('driver', 'both'), 'driver');
assert.equal(sceneFor('usta', null), 'repair');
assert.equal(sceneFor('usta', 'tow'), 'tow');
assert.equal(sceneFor('usta', 'both'), 'both');

assert.equal(ctaRoleKey('usta', null), null);
assert.equal(ctaRoleKey('driver', null), 'welcome.asDriver');
assert.equal(ctaRoleKey('usta', 'tow'), 'welcome.asTow');
console.log('welcomeChoice: ok');
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd callusta-app && node scripts/test-welcome-choice.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `welcomeChoice.ts`.

- [ ] **Step 3: Implement `welcomeChoice.ts`** with the signatures above.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd callusta-app && node scripts/test-welcome-choice.mjs`
Expected: `welcomeChoice: ok`

- [ ] **Step 5: Add `offersTowing?: boolean` to the `Auth` params and preselect it in AuthScreen**

In AuthScreen, change the initial state to `useState(route.params.offersTowing ?? false)`.

- [ ] **Step 6: Type-check**

Run: `cd callusta-app && npx tsc --noEmit`
Expected: exit 0.

### Task 4: `AnimatedMark` (logo intro) and the new Welcome layout with i18n

**Files:**
- Create: `callusta-app/src/components/welcome/AnimatedMark.tsx`
- Modify: `callusta-app/src/screens/WelcomeScreen.tsx` (rewrite)
- Modify: `callusta-app/src/i18n/{tr,en,ar,ru,fa}.ts`

**Interfaces:**
- Consumes:
  - `Button`, `SelectTile`, `Segmented` (Tasks 1–2)
  - `authTarget`, `ctaRoleKey`, `sceneFor` (Task 3)
  - `isReduceMotion` (Task 1)
- Produces: `AnimatedMark({ size, playKey }: { size: number; playKey: number })`. It renders the Usta Çağır mark plus the "Usta Çağır" wordmark, and replays its intro whenever `playKey` changes.
- i18n keys added under `welcome`:
  - `chip`, `sub`
  - `driverTitle`, `driverSub`, `ustaTitle`, `ustaSub`
  - `serviceQuestion`, `svcRepair`, `svcTow`, `svcBoth`
  - `continue` (with `{role}` placeholder), `asDriver`, `asRepair`, `asTow`, `asBoth`
  - `fleetLink` (changed)
- Keep `towingTitle`, `mechanicTitle`, `tag`, `continueAs`: AuthScreen and others still read them.

- [ ] **Step 1: Add the strings to all 5 dictionaries**

Turkish and English copy comes from the mockup's `TL` object (`docs/design/explorations/sol/index.html` around line 1711, keys `t1 t1s t2 t2s svcq o1 o2 o3 sub pilot fleet`). Map them:

| Mockup key | App key |
|---|---|
| `t1` | `driverTitle` |
| `t1s` | `driverSub` |
| `t2` | `ustaTitle` |
| `t2s` | `ustaSub` |
| `svcq` | `serviceQuestion` |
| `o1` / `o2` / `o3` | `svcRepair` / `svcTow` / `svcBoth` |
| `sub` | `sub` |
| `pilot` | `chip` |
| `fleet` | `fleetLink` |

The ar/ru/fa values come from the same `TL` object. Set `continue` to `'Devam et — {role}'` in tr (other languages from the mockup's CTA strings in the same object). Set `asDriver` to `'Sürücü olarak'`, `asRepair` to `'Usta olarak'`, `asTow` to `'Çekici olarak'`, `asBoth` to `'Usta + çekici olarak'`, and match the mockup for the other languages.

Run: `cd callusta-app && npx tsc --noEmit` → exit 0. A missing key in any language fails here.

- [ ] **Step 2: Build `AnimatedMark`**

Mark geometry: copy the `<path>`/`<rect>` elements from `callusta-backoffice/src/components/ui.tsx` `BrandMark` (viewBox `0 0 64 64`).

Timeline, from mockup CSS lines 300–335 (`pinDrop`, `draw`, `sweep`, `pop`, `letter`), total ≈1.6s:
1. The pin (layer 1: pin + cab) drops 48px with a bounce over 700ms.
2. The ring (layer 2: `AnimatedPath` with `strokeDasharray`/`strokeDashoffset` 100 → 0) draws over 600ms from 300ms.
3. Then the ring loops a 10/90 dash "sweep", which is skipped under reduced motion.
4. The wrench (layer 3) pops from scale 0 at 800ms.
5. The wordmark letters rise in, staggered 40ms each, from 900ms.

Use stacked absolutely-positioned `Svg` layers inside `Animated.View`s for the transforms. Use `Animated.createAnimatedComponent(Path)` for the dash offset, and the `ease` curve from `Motion.tsx`. Under reduced motion, render the final state.

- [ ] **Step 3: Rewrite `WelcomeScreen`**

Structure, top to bottom (mockup `#welcome`, markup lines ~777–962, CSS lines ~300–500):
- **Map backdrop:** the full-width illustrated map at the top ~45% of the screen. It's an SVG with a paper background, `panelLine` streets and a dotted `accent` road. Copy a simplified version of the mockup `#world` symbol, lines 515–555, **without** any `labels` text.
- **Language chips:** the existing language chip row, floating at the top. Keep the current `setLang` behaviour.
- **Logo card:** a centred white card holding `AnimatedMark`. When a role is selected, it animates to the top-left at scale 0.5, as in mockup CSS line 460.
- **Map chip:** a pill with a green live dot and `welcome.chip`.
- **Bottom sheet:** a `paper` panel with top radius 26 and a grabber, containing:
  - an `h1` title (`welcome.tag`) and the `welcome.sub` caption
  - a row of two `SelectTile`s (Sürücü, Usta)
  - when Usta is selected, the `serviceQuestion` label and a `Segmented` with 3 options, revealed with a 250ms height/opacity animation
  - a `Button variant="primary" size="lg" block`. Its label is `t('welcome.continue', { role: t(ctaRoleKey(...)) })` when complete, otherwise `t('welcome.continue', { role: '' })` trimmed, and it's disabled while `authTarget(...)` is null.
  - the `fleetLink` caption
- **Behaviour:**
  - Tapping a tile only selects it. Switching to Sürücü clears the service.
  - The CTA calls `navigation.navigate('Auth', authTarget(role, service)!)`.
  - The selection is kept in component state, so it survives coming back from Auth.
  - `AnimatedMark`'s `playKey` increments only on first mount.

Leave a placeholder `View` where `WelcomeScene` goes (Task 5).

- [ ] **Step 4: Type-check and test**

Run: `cd callusta-app && npx tsc --noEmit && node scripts/test-welcome-choice.mjs`
Expected: exit 0 and `welcomeChoice: ok`.

- [ ] **Step 5: Visual check on the emulator** (`adb exec-out screencap -p`)

Expected:
- (a) Cold start plays the pin drop → ring → wrench → letters.
- (b) Sürücü selected: check badge shows, CTA reads "Devam et — Sürücü olarak" and is enabled.
- (c) Usta selected: the service question appears and the CTA is disabled until an option is picked.
- (d) Arabic selected: the layout is mirrored, and tile labels wrap rather than clip.
- (e) "Sadece çekici" → Auth title shows the towing company role.
- (f) "Tamir + çekici" → Auth (signup tab) shows "offers towing" set to yes.

### Task 5: `WelcomeScene`, reactive animated map scenes

**Files:**
- Create: `callusta-app/src/components/welcome/WelcomeScene.tsx`
- Modify: `callusta-app/src/screens/WelcomeScreen.tsx` (replace the placeholder)

**Interfaces:**
- Consumes: `WelcomeScene` type and `sceneFor` (Task 3), `isReduceMotion`, `ease` (Motion.tsx).
- Produces: `WelcomeSceneView({ scene }: { scene: WelcomeScene })`. An SVG overlay with the same viewBox as the mockup `.scenes` (`0 0 390 384`) that sits over the map backdrop.

- [ ] **Step 1: Port the four scenes** from the mockup `.scenes` group (markup from line ~600; keyframes at CSS lines 488–497). Drop every place-name text.
  - `driver`: truck with blinking hazards (`haz`), two radar rings (`radar`), usta pins lighting up in sequence (`pbLit`/`ping`), a route drawing from the nearest usta (`routeD`) and an ETA tag (`etaA`).
  - `repair`: workshop with the "USTA ATÖLYESİ" sign, a roller door (`door`), a van driving along the road to the broken truck, and a "+₺1.800" popper.
  - `tow`: a tow truck leaves the depot, hooks the broken truck and tows it away along the road.
  - `both`: the workshop sends out both the van and the tow truck.
  - `idle`: renders nothing.

Each scene is a group whose opacity cross-fades over 400ms when `scene` changes. Only the visible scene runs its loops: start them on show, `.stop()` them on hide. Loops are gentle, with a 3–4s cycle. Under reduced motion, show each scene's key frame, static.

- [ ] **Step 2: Wire it in.** Replace the placeholder with `<WelcomeSceneView scene={sceneFor(role, service)} />`.

- [ ] **Step 3: Type-check**

Run: `cd callusta-app && npx tsc --noEmit`
Expected: exit 0.

- [ ] **Step 4: Visual and switching check on the emulator**

Expected:
- One screenshot per scene (driver, repair, tow, both) matches the mockup's scene.
- Tapping Sürücü → Usta → Sürücü ten times quickly then waiting 2s shows only the driver scene, and the CTA reads "Sürücü olarak".
- No red-box errors or yellow warnings about animations in the Metro log.

### Task 6: Final check of both phases

- [ ] **Step 1:** Run `cd callusta-app && npx tsc --noEmit && node scripts/test-welcome-choice.mjs`. Expected: exit 0 and `welcomeChoice: ok`.
- [ ] **Step 2:** Run through the app in Expo Go on the emulator: Welcome (all 5 languages) → Sürücü → Auth → back → Usta → each service → Auth. Then the demo-menu scenarios 1–7, to confirm the restyled buttons didn't break other screens. Capture screenshots of Welcome TR, Welcome AR, and one other screen with `PrimaryButton`.
- [ ] **Step 3:** Write a short note in `docs/design/explorations/sol/NOTES.md` under a new heading "Implemented in app (Phase 1–2)": what shipped, plus any deviation from the mockup and why.
