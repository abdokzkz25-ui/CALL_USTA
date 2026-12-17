# Account Data and Fleet Vehicle Management Plan

## Goal

Make each account dashboard show and manage the data that belongs to its account type. Fix the specific fleet issue where the account request accepts the CSV, but the active fleet dashboard still shows `0 / 0` trucks and has no add, edit, assign, or remove controls.

## Confirmed current behavior

- The fleet request action parses the submitted CSV and calls `submit_fleet_account_request`.
- That database function stores each uploaded row in `account_request_trucks`, linked to the application request. These are application records awaiting staff review; they are not active fleet assets.
- The `/fleet` page loads `getFleetData(profile.fleet_id)`. In Supabase mode, `src/lib/data/fleet.ts` currently returns `trucks: []` with a comment that no table exposes fleet truck data to this page. The dashboard consequently shows zero trucks even after it has truck rows in the request.
- The fleet dashboard has no truck add/edit/archive UI.
- Drivers already have a `vehicles` table and their dashboard reads it, but the web dashboard tells drivers to add vehicles in the mobile app.
- Towing already has `tow_trucks`, membership, and company-linked job tables; `/towing` reads trucks but has no truck management actions.
- Mechanic dashboard data comes from Supabase jobs, quotes, and payment queries, but profile/service settings are not managed there. Its paid-payment count currently is not filtered to the signed-in mechanic.
- Account roles in the app are `driver`, `mechanic`, `towing_company`, `fleet_manager`, `support_agent`, and `admin`.

## Product decisions and assumptions for this plan

1. A submitted CSV remains an application snapshot until the request is approved. Approval is the point where its trucks become active fleet inventory.
2. Fleet-owned trucks and driver-owned personal vehicles remain separate records. A driver can be assigned to a fleet truck without becoming its owner.
3. “Remove truck” means deactivate/archive it so jobs, invoices, and audit history retain their references. Hard deletion is blocked when history references the vehicle.
4. The CSV depot coordinates are for depot location. Live truck position is separate and must only come from an authenticated driver/mobile location update.
5. Use the current Supabase project, server-side Supabase client, and migrations. Avoid new paid services for this work.

## Data model by account type

| Account type | Existing Supabase records | Dashboard data and planned management |
| --- | --- | --- |
| Driver | `profiles`, driver-owned `vehicles`, `jobs`, job `quotes`, `payments` | View/edit own profile and personal vehicles; view own jobs, quotes, and payments. For company drivers, show only fleet vehicles assigned to them and preserve fleet manager control of fleet assets. |
| Mechanic | `profiles`, `mechanic_profiles`, assigned/open `jobs`, `quotes`, `reviews`/payments | Edit services, certifications, service radius, mobile capability, and availability; view permitted open/assigned work and only their own quote and payout information. |
| Towing company | `towing_company_profiles`, `tow_company_members`, `tow_trucks`, towing-linked `jobs` | Manage company details and own trucks; activate/deactivate, edit type/capacity, and see company jobs. Add member management only within company owner authority. |
| Fleet manager | `profiles.fleet_id`, `fleets`, `fleet_drivers`, `fleet_invoices`, jobs/quotes, application `account_request_trucks` | See own fleet, active trucks, drivers, depot locations, jobs, approvals, and invoices; add/edit/assign/deactivate trucks. Imported application vehicles transfer to this inventory only on approval. |
| Support agent | `account_requests`, `account_request_trucks`, `verification_reviews`, support records | Review assigned/allowed application and verification queues; cannot administer users, fleet assets, or roles. |
| Admin | `profiles`, server-side Auth projection, admin audit/removal records, all approved staff views | Search users, manage account status/roles with existing protections, inspect fleet/application health, and audit administrative changes. No service-role key in the browser. |

## Proposed fleet inventory model

Add normalized, fleet-owned records rather than overloading `vehicles` (which requires a driver owner) or `tow_trucks` (which belongs to a towing company).

- `fleet_depots`: `id`, `fleet_id`, name, address, latitude/longitude, timestamps, archived state. Deduplicate repeated CSV depot details within the same fleet.
- `fleet_vehicles`: `id`, `fleet_id`, `depot_id`, plate, truck type, make, model, year, optional `assigned_driver_id`, active/archive fields, created/updated timestamps.
- Enforce normalized unique plate per fleet, valid coordinates/year, and an assignment that points to a driver in the same fleet.
- Keep the source request and its uploaded vehicle snapshot for traceability. Store source request and import timestamps on active inventory or in a dedicated import batch record.
- Convert approved application inventory to `fleet_depots` and `fleet_vehicles` inside one database transaction. Make retries idempotent and report plate/depot conflicts to the reviewer instead of silently skipping rows.
- Add the tables to generated database types and the server-side fleet data layer.

## Access rules

- Enable RLS on every new public table.
- Fleet managers can read/write only rows for their own `current_fleet_id()`; cannot reassign the fleet ID or bypass vehicle assignment checks.
- Drivers can read only their assigned active fleet vehicle plus their own `vehicles`; they cannot mutate fleet-owned inventory.
- Towing-company members can manage only trucks for their own active company membership; other fleets and tow companies remain isolated.
- Mechanics can read only the job and service data needed for their own profile and assigned jobs. Earnings must be tied to the mechanic's own jobs/quotes, not a global paid-payment count.
- Support agents can inspect application/verification records under the existing support policies; they cannot change roles or manage vehicles.
- Admin operations remain explicit server-authorized actions with audit records. Keep Auth Admin operations server-only.
- GPS coordinates and location timestamps are tenant-scoped and excluded from the support/admin list unless the operational task requires them.

## Implementation phases

### Phase 1 — Inventory and migration design

- Reconcile the deployed schema and migration history before writing schema changes.
- Count approved/pending fleet applications and `account_request_trucks`; identify requests whose `fleet_id` is already assigned.
- Define plate normalization, duplicate handling, existing application backfill rules, and archive behavior.
- Add RLS/index/constraints for `fleet_depots` and `fleet_vehicles`; review database policies before applying to production.

### Phase 2 — Fleet application approval handoff

- Update the admin review transaction so approving a fleet request promotes its CSV rows into active fleet inventory atomically.
- Ensure rejection/blocked requests do not create active fleet inventory.
- Add admin review preview of truck count, depot count, duplicate plates, and invalid/conflicting rows before approval.
- Backfill already-approved requests safely; leave pending applications untouched.

### Phase 3 — Fleet manager web controls

- Replace the hard-coded empty trucks result with a tenant-scoped database query.
- Add a “Vehicles” section to `/fleet` showing totals, active/archived status, plate, type, make/model/year, depot, and assigned driver.
- Add truck create/edit, depot create/edit, driver assignment/unassignment, deactivate/restore, and safe confirmation flows.
- Support CSV import with a preview and row-level errors; support manual entry as an alternative. Reuse CSV parser after fixing quoted-field parsing.
- Show “depot location” distinctly from live GPS; show live status only when an actual driver location ping exists. Remove or clearly label demo/animated location data in production.

### Phase 4 — Driver and provider account data

- Drivers: add web forms to add/edit personal vehicles where permitted; link company-driver views to fleet assignments and make ownership read-only for fleet vehicles.
- Mechanics: add profile/service/availability settings and correct mechanic-specific jobs, quotes, and payment aggregation. Avoid broad payment queries that expose or count other providers' records.
- Towing companies: add truck CRUD against existing `tow_trucks`, member/driver permissions, and company profile editing; retain job-based references when a truck is deactivated.

### Phase 5 — Support and admin account dashboards

- Support: provide searchable application/verification queues with clear read/review permissions and an auditable review decision.
- Admin: provide an account-role and status view tied to Supabase Auth/profile projection; add fleet health/vehicle inventory visibility where useful, while preserving last-admin and retention protections.
- Ensure every visible dashboard count comes from the account's permitted database rows, not a demo constant or an unscoped aggregate.

### Phase 6 — Verification and rollout

- Use dedicated test accounts for all six roles and at least two fleets/tow companies to test tenant boundaries.
- Verify a submitted 20-row CSV creates only request snapshot rows, approval creates exactly 20 active fleet vehicles, and the fleet dashboard then reports 20.
- Verify add/edit/assign/deactivate/restore and duplicate-plate errors; ensure deactivated trucks remain referenced by historical jobs.
- Verify a driver sees an assigned fleet truck but cannot modify it; fleet A cannot read fleet B; one towing company cannot read another company's truck or jobs; support cannot manage users; only admin can manage roles.
- Verify location privacy, empty/error/loading states, mobile layout, and production demo-data handling.
- Deploy in order: migration and policies, application approval handoff, web controls, then role-specific dashboard settings. Check the live site after each deployment.

## Acceptance criteria

- Approved fleet CSV vehicles appear in `/fleet` with the correct truck and depot counts.
- Fleet managers can add, edit, assign, deactivate, and restore their own trucks from the web dashboard.
- Truck history remains linked to old jobs after deactivation.
- CSV upload supports ordinary Excel-generated quoted CSV, displays actionable validation errors, and previews before submission.
- Each role's dashboard reads only its allowed records, shows real database-backed values, and provides the expected management controls for that role.
- No cross-tenant access is possible through UI, server actions, direct Supabase Data API calls, or RPCs.
- The dashboard never implies depot coordinates are live truck GPS positions.

## Open decisions to confirm during implementation

- Should a fleet manager be able to permanently delete a truck with no job history, or should all truck removals stay reversible through archive/deactivate?
- Should fleet drivers be assigned to one active truck at a time, or may they operate multiple trucks in a shift?
- Should the fleet manager or driver be the source of truth for a company truck's plate and vehicle details? This plan assumes the fleet manager owns those fields.
- Should a role account have only one role, as the current profile schema does, or can one user be both mechanic and towing provider? This plan assumes one primary role with company memberships where appropriate.
