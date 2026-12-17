# CALL_USTA Project Handoff

**Prepared:** 2026-12-17  
**Repository:** `C:\Users\msi\Downloads\TRUK SAAS project\CALL_USTA\callusta-backoffice`  
**Branch:** `feat/web-role-dashboards-and-deploy-readiness`  
**Production URL:** https://call-usta-backoffice.callusta.workers.dev  
**GitHub PR:** https://github.com/AYMENsl25/CALL_USTA/pull/5

> This handoff summarizes the work and decisions from the start of this effort, plus current findings and next steps. It deliberately contains no passwords, OAuth tokens, Supabase keys, or secret values.

## 1. Project goal and conversation history

The work started with a request to review a new PR, check whether the web app worked, deploy the web version, and provide dashboard access for drivers, mechanics, and towing companies. The scope expanded to include:

- Explain admin login and account signup: normal signup creates a regular account; role elevation to admin is controlled by an existing admin/database provisioning, not by choosing admin during public signup. Signup requires an email that can receive verification if Supabase email confirmation is enabled.
- Add an admin view of existing users and their roles, with account controls. The owner chose the retention approach: suspend/anonymize accounts with linked business history, and only hard-delete Auth identities when no linked business records remain.
- Replace manual fleet vehicle data entry with a CSV upload containing one truck per row, truck details, and depot location fields. User approved this field set. Keep business/contact information in the shorter form and fleet truck inventory in CSV.
- Apply the required migrations without creating a Supabase development branch, because the project uses Supabase Free and the owner chose not to incur branch costs.
- Configure the Cloudflare Worker secret, deploy, inspect production, and prepare account-role test scenarios.
- Continue the unfinished work on fleet vehicle management and database-backed dashboards across all account types.

## 2. Work completed before this handoff

### PR and web dashboards

- Implemented web dashboards/route trees for the six account types: `driver`, `mechanic`, `towing_company`, `fleet_manager`, `support_agent`, and `admin`.
- Protected dashboard routes by profile role. Public signup does not self-assign privileged roles.
- Added the admin user directory and server-side account controls on the PR branch.
- Added fleet application CSV intake and admin application review work.
- PR #5 is open at the URL above. At the earlier check, CI was still reported as `in_progress`; recheck PR checks before merging.

### Database and retention

The following migrations were applied to the connected production Supabase project and verified during the previous work:

- `20261217132000_fleet_intake_and_admin_user_management.sql`
- `20261217153200_preserve_user_activity_on_removal.sql`

The account removal workflow checks business references. Linked history should be preserved by anonymizing/suspending the profile; hard deletion is limited to accounts with no linked product records. Last-admin/self-removal protections and audit recording were part of the implementation.

### Cloudflare configuration and deployment

- The Cloudflare Worker secret `SUPABASE_SERVICE_ROLE_KEY` was configured and its presence confirmed by secret listing. Do not reveal or copy its value into source code or this file.
- The user ran `npm.cmd run deploy:vinext` successfully in their PowerShell environment.
- Worker: `call-usta-backoffice`
- Deployment URL: https://call-usta-backoffice.callusta.workers.dev
- Reported deployment version: `e1bec6ad-2191-4cb7-871d-847e125f42ee`
- The public homepage loaded in browser review. The admin directory was not fully validated in a signed-in browser session, because a dedicated admin test account/session was not available.
- Build output included warnings about sourcemaps, large client chunks (including the truck map), duplicate CSS, and some route classifications. Deployment still succeeded.

### Fleet CSV and role testing artifacts

Created under `docs/`:

- `user-type-test-scenarios.csv` — six role rows with test scenario, URLs, access-control expectations, and placeholder email fields.
- `user-role-test-scripts.md` — step-by-step manual scripts for driver, mechanic, towing company, fleet manager, support agent, and admin. Use dedicated test accounts; do not test destructive actions against real users.
- `sample-fleet-upload-20-trucks.csv` — 20-row demo inventory. It uses recognizable corridor locality names (İçmeler/Tuzla, Sultan Orhan/Gebze, Diliskelesi/Dilovası, Sanayi/İzmit) and approximate locality/landmark coordinates. Truck plates and depot labels are demo data, not the user's verified fleet details. Enter truck count `20` when testing this file.
- `account-data-and-fleet-management-plan.md` — plan for fleet truck management and database-backed views for all account types.

The earlier 40-row sample was reduced to 20 rows after the user saw a CSV validation error. The 20-row file was then updated with unquoted values and without commas inside fields to work around a parser defect (see current issues).

## 3. Current fleet issue and confirmed root cause

The user's production screenshot shows the fleet dashboard with `0 trucks · 0 drivers`, an empty live map, and no truck management controls.

This matches the code:

1. Fleet signup accepts truck CSV data.
2. `submit_fleet_account_request` writes rows to `account_request_trucks`, attached to the fleet application. These rows are the application snapshot; they are not active fleet inventory.
3. `src/lib/data/fleet.ts` returns `trucks: []` in the live Supabase path. The code comment says no fleet-truck/location source is wired to the dashboard.
4. `/fleet` has no visible add/edit/assign/deactivate/restore truck controls.
5. Therefore, receiving a successful CSV upload does not currently make trucks appear in the operational fleet dashboard.

This is the first feature to resolve. The plan proposes a distinct fleet-owned inventory model and an approval handoff that promotes application truck rows to active inventory transactionally.

## 4. Important database/data model observations

- `profiles` has a single primary role and `fleet_id` linkage.
- `vehicles` represents driver-owned vehicles and has a required `driver_id`; do not repurpose it as fleet inventory.
- Towing already has company-specific tables, including `towing_company_profiles`, `tow_company_members`, and `tow_trucks`; the towing web page reads trucks but has no management UI.
- `mechanic_profiles` stores mechanic services/certifications/availability data. The mechanic web dashboard does not yet offer profile settings. Source review also found a paid-payment count query that should be scoped to the signed-in mechanic's own work.
- Fleet uses `fleets`, `fleet_drivers`, `fleet_invoices`, jobs/quotes, and `account_request_trucks` for submitted inventory snapshots.
- Support review uses application/verification/support records; admin role management is backed by profile/Auth server-side operations.
- GPS location is separate from depot address/coordinates. Do not present depot coordinates as a truck's live GPS point. Real truck positions must come from authenticated driver/mobile location pings and remain fleet-scoped.

See `docs/account-data-and-fleet-management-plan.md` for the role-by-role data map, proposed schema, RLS rules, phases, acceptance criteria, and open decisions.

## 5. CSV parser defect

`src/lib/data/fleet-csv.ts` contains a quote-state bug. The parser sets `quoteClosed` when it finishes a quoted CSV field, but does not clear it after a comma. A standards-compliant CSV that quotes each field (such as the first PowerShell-generated sample) can therefore be rejected as malformed with the UI error “The CSV could not be read or its format is invalid.”

A workaround sample was created with unquoted fields and no commas within any field. The product parser still needs a real fix so normal Excel-generated CSV files can be uploaded. Add regression cases for quoted headers/values, escaped quotes, commas inside quoted text, CRLF, BOM, malformed quotes, duplicate plates, and truck-count mismatch when implementing.

## 6. MCP connectors and tools used

Tool names available in a later session may vary. Known tools/connectors used in this work:

- **Supabase MCP (`mcp__supabase`)** — applied production migrations and ran SQL/schema verification. Tool operations included migration application and SQL execution (`mcp__supabase__apply_migration`, `mcp__supabase__execute_sql`); table/migration inspection was also used during the database work. Do not create a Supabase branch without considering Free-plan cost and getting the owner's approval.
- **GitHub MCP (`mcp__codex_apps__github_*`)** — worked with repository and PR #5, including updates to the PR branch through the connected GitHub integration when command-line push was blocked by the environment's DNS/network access.
- **Codex PR attachment (`mcp__codex_app__attach_pull_request`)** — attached PR #5 to the chat for review continuity.
- **Browser UI (`mcp__cua_repl.js`)** — opened and reviewed the deployed public homepage. Authenticated admin testing remains outstanding.
- **Local shell** — `functions.exec` / `exec_command` with PowerShell for inspecting files, git state, generating CSV/Markdown artifacts, and running scripts.

No MCP tool should be given or asked to print the contents of a secret. Use secrets management for credentials.

## 7. CLI commands and PowerShell notes

Run commands from:

`C:\Users\msi\Downloads\TRUK SAAS project\CALL_USTA\callusta-backoffice`

PowerShell's script execution policy blocked `npm`/`npx` PowerShell scripts (`npm.ps1` and `npx.ps1`). Use the Windows command shims:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build:vinext
npm.cmd run deploy:vinext
```

The earlier local checks completed successfully before production deployment: typecheck, lint, unit/test script, and Vinext build.

Cloudflare auth/secret commands used by the owner:

```powershell
npx.cmd cf auth login
npx.cmd cf workers secrets list --worker call-usta-backoffice
npx.cmd cf workers secrets update SUPABASE_SERVICE_ROLE_KEY --worker call-usta-backoffice --type secret_text
```

The secret update command prompts for the value interactively; do not paste that value into chat or shell history. `cf auth login` reported an existing valid login. The initial secret update attempt returned `fetch failed`; the user later completed an interactive update and secret listing showed `SUPABASE_SERVICE_ROLE_KEY`.

A Git push from the agent environment was blocked by DNS/network access, so GitHub MCP was used to update the remote PR. Local and remote PR commit hashes were previously different but their trees matched at that check; verify the current PR head and local branch before pushing/merging.

## 8. Current repo state at handoff

- Branch: `feat/web-role-dashboards-and-deploy-readiness`
- Local HEAD at check: `7956d77 Add fleet intake and admin user management`
- Recent commits: `5a65dec Harden dashboard data loading and clarify web roles`; `7bcb1d7 Add web role dashboards and deployment checks`; `838c98e test: assert fleet assignment update result`; `ae86326 fix: enforce job fleet ownership on updates`.
- `git status --short` showed `?? docs/` (untracked). The folder contains the test CSV/scripts, fleet demo CSVs, and fleet/data plan. `HANDOFF.md` will also be a new file. Review and commit the desired docs before expecting them in GitHub/production.
- No code fix for truck inventory management or CSV parser has been implemented in this current continuation; the current deliverable is the plan and handoff documentation.

## 9. Recommended next work

1. Recheck PR #5 state and the deployed Worker version before further production changes.
2. Fix and verify the CSV parser with standard quoted CSV regression cases.
3. Inspect current production fleet application/request rows and migration status without exposing company PII; classify pending versus approved applications before backfill.
4. Implement the fleet inventory schema (`fleet_depots` and `fleet_vehicles`, or an equivalent normalized design), indexes, constraints, and owner/driver RLS.
5. Make application approval transactionally create active fleet inventory; backfill only previously approved applications, preserving pending status and source history.
6. Add fleet dashboard inventory CRUD: add/edit, assign/unassign driver, deactivate/restore, CSV preview/import, and visible depot location. Preserve historical job references.
7. Wire remaining role-specific web controls/data as specified in the plan: driver-owned vehicles, mechanic profile and scoped earnings, towing company truck/member management, support review, and admin role/user audit views.
8. Verify with dedicated test users for all six roles and at least two fleets/tow companies. Check RLS and direct API access, not just UI hiding.
9. Run typecheck, lint, tests, and production build; review the diff; deploy through the authorized Cloudflare workflow; verify the live dashboard and admin flows.

## 10. Security and test safety reminders

- Never put service-role keys, OAuth tokens, passwords, or session tokens in Git, CSV files, screenshots, browser bundles, or this handoff.
- Use dedicated test accounts and synthetic test jobs/vehicles for role checks.
- Do not test permanent deletion, role demotion, or suspensions on real users. Permanent deletion is allowed only after the business-record preflight confirms no linked records; history-bearing users should be anonymized/suspended and retained.
- Fleet CSV demo addresses/coordinates are not verified company depots. Replace all demo fields with the fleet's actual authorized data before a real account application.
