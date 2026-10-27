# Codex review — back office fleet dashboard + landing page

- Date: 2026-10-23 · Codex CLI 0.161.0, configured `gpt-6.1-sol` · read-only, files passed inline

Model: GPT-6. Static review of supplied snippets only; no commands run.

**No P0 found. One P1 authorization gap found.** Direct fleet-owned collections are scoped correctly, but the supplied code is insufficient to certify complete tenant isolation: session handling, fleet layout, and the second fleet’s seed were not included.

- **P1 — Server actions do not require the fleet-manager role.**  
  `src/app/fleet/actions.ts:31,60,92`  
  **Impact:** Any authenticated non-manager profile with a `fleet_id` passes these checks. It can approve or decline that fleet’s jobs, create enrollment tokens, and retrieve escalated job IDs through action calls. A layout role check does not replace authorization inside each action. The fleet comparison prevents selecting another fleet’s jobs, but does not establish manager authority.  
  **Fix:** Require `profile.role === "fleet_manager"` and a non-null `fleet_id` inside every exported action, preferably through a shared authorization helper.

- **P2 — Map tooltip still accepts plate data as HTML.**  
  `src/app/fleet/LeafletMap.tsx:41`  
  **Impact:** Popup content uses `textContent` safely, but Leaflet tooltip strings are interpreted as HTML. A plate containing an HTML event-handler payload could execute when the tooltip opens. With fixed in-memory seed data, no attacker-controlled write path is demonstrated; accepting external plate values would make this a stored-XSS risk.  
  **Fix:** Create a DOM element, assign `textContent = t.plate`, and pass that element to `bindTooltip`.

- **P2 — “Approved spend” uses the last array entry without checking quote approval.**  
  `src/app/fleet/page.tsx:123–124,136–137`  
  **Impact:** For a job with multiple quotes, array order determines the amount. An appended pending or rejected revision can replace the accepted price in spend totals and category/truck breakdowns. `approveFleetJob` similarly accepts the last quote without validating its status (`src/app/fleet/actions.ts:52–53`).  
  **Fix:** Record the quote ID approved at the relevant gate. Calculate spend from that approved quote, and validate the selected quote and job together when approving.

- **P2 — The “live” map never refreshes its positions or ages.**  
  `src/app/fleet/FleetLive.tsx:26–32`; `src/app/fleet/page.tsx:155–158`  
  **Impact:** Positions, elapsed time, and stale-state classification remain those from the server render. A fresh location can continue appearing fresh after the 15-minute threshold while the dashboard stays open.  
  **Fix:** Periodically refresh fleet-scoped truck data and recompute location age, or clearly label the display as a snapshot with its capture time.

- **P3 — Public-route matching also opens unrelated prefix routes.**  
  `src/proxy.ts:12`  
  **Impact:** `/` is correctly an exact match and does not expose every route. However, `/login-anything`, `/signup-admin`, and similar paths bypass the coarse authentication gate if such routes exist.  
  **Fix:** Match `pathname === p`, adding `pathname.startsWith(p + "/")` only where public descendants are intentional.

- **P3 — Multiple open jobs select the oldest job for a truck.**  
  `src/app/fleet/page.tsx:121,151`  
  **Impact:** Jobs are sorted newest first, but constructing the map overwrites earlier entries with older ones. A truck’s displayed active job can therefore be outdated.  
  **Fix:** Retain the first job per plate, or enforce one open job per truck.

The shown jobs, trucks, roster, invites, and invoices are fleet-scoped; quotes are scoped through those jobs. Profile-name lookups rely on those records referencing authorized drivers rather than independently checking membership.

Landing-page payment wording explicitly describes direct payment, coverage is limited to the pilot corridor, and no testimonials or ratings appear. No misleading claim found in those areas. Monthly spend deliberately uses the **request month**; label that basis so users do not interpret it as payments or approvals made this month.
## Fixes applied

- P1: `fleetManager()` guard (role `fleet_manager` + fleet_id) inside every server action.
- P2: Leaflet tooltip built from a text node, not an HTML string.
- P2: spend uses the accepted quote; approval only accepts a pending quote.
- P2: map is labelled as a snapshot with its time (no live polling yet).
- P3: public paths matched exactly (or real sub-paths); newest open job per truck.
- Verified: `/login-anything` now redirects to /login; second fleet manager sees 0 of fleet 1's plates.
