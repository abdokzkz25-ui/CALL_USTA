# Codex code review — localisation batch A1/A2/A3/A7

- Date: 2026-10-23 · Reviewer: Codex CLI 0.161.0, configured `gpt-6.1-sol` · read-only, diff passed inline (Windows sandbox can't read files)

## Round 1

Model: Codex (GPT-6). Inline-only review; no commands run.

- **P1 — Pending GPS overwrites the driver’s manual pin.** `callusta-app/src/screens/HomeScreen.tsx:97–102`  
  While GPS is pending, the driver can position the pin and enable dispatch. The eventual fix unconditionally replaces that selection, potentially sending help to a different location. It can also mutate the shared coordinate after leaving Home. **Fix:** invalidate pending GPS operations on manual movement and unmount; apply results only when their operation ID remains current.

- **P2 — GPS freshness is measured from receipt, not the actual fix.** `callusta-app/src/screens/HomeScreen.tsx:102`  
  `fix.timestamp` is discarded; `setDriverPin()` records `Date.now()`. An old position returned by the location provider appears fresh for another five minutes, with an incorrect displayed fix time. Unknown accuracy also appears as **±0 m**. **Fix:** preserve the provider timestamp and render null accuracy as unknown.

- **P2 — Async Home updates survive unmount.** `callusta-app/src/screens/HomeScreen.tsx:84–103`  
  Both GPS and reverse geocoding continue after cleanup, invoking state updates; GPS additionally changes global dispatch coordinates. The effect only cancels the interval. **Fix:** guard all asynchronous completions with lifecycle/operation tokens, including geocoding label updates.

- **P2 — Back-office issue labels still expose English codes.** `callusta-backoffice/src/app/fleet/page.tsx:7,127–128`  
  `CATEGORY_TR` uses `tires`, whereas the mobile category is `tire`; it also omits `diesel`, `trailer`, and `reefer`. Subcategories are printed raw, so requests can display identifiers such as `wontStart`. **Fix:** map every shared category/subcategory ID to Turkish and use a translated fallback.

- **P3 — US payment rails remain presented as usable.** `callusta-app/src/i18n/tr.ts:309–318`  
  ComCheck/EFS remains a selectable, supposedly verified payment method for the Türkiye demo. This is retained behaviour, but remains a US-ism and misleading payment presentation. **Fix:** explicitly label these methods as simulated/unavailable until the payment localisation work removes or replaces them.

**No P0 found.** The GPS/manual-pin race is the P1 finding.
## Fixes applied

- P1: `gpsOp` counter in HomeScreen; manual pin move and unmount invalidate a pending GPS fix.
- P2: provider `fix.timestamp` stored as `fixedAt`; unknown accuracy shown as `±? m`.
- P2: back office category + per-category sub-issue Turkish maps (copied from app `tr.ts`), fallback "Diğer".
- P3 ComCheck/EFS: deferred to A5 (payments cleanup) — see DECISIONS.md.

## Round 2 (re-review)

Model: GPT-6 (Codex).

- **P1 GPS overwrites manual pin: Fixed.** Manual moves invalidate pending GPS operations (lines 101, 120).
- **P2 timestamp / null accuracy: Fixed.** GPS timestamp reaches `setDriverPin`; null accuracy displays `?`.
- **P2 updates after unmount: Not fully fixed.** Pending GPS is invalidated, but reverse geocoding still mutates `driverPin.label` and calls `rerender()` after unmount (lines 89–94). Media pickers also lack unmount guards.
- **P2 backoffice labels: Fixed** for the supplied category/subcategory codes and rendering.

**New P0/P1:** None identified in the supplied code. HomeScreen stops at line 175, so submission and remaining rendering cannot be assessed.
Accepted as-is: reverse-geocode label write after unmount is guarded by pin-coordinate equality (label stays correct), and `rerender()` on an unmounted component is a no-op in React 18+. Media-picker unmount guards are pre-existing.
