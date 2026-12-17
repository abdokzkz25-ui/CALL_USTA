# Usta Çağır (Call Usta): guide for coding agents

Roadside repair and towing for trucks in Türkiye. A driver asks for help, an
usta gives a price range, the driver or the fleet manager approves, the work is
done, and the driver pays in cash or the fleet is billed.

## Where things live

| Path | What |
|---|---|
| `callusta-app/` | Phone app for drivers, ustas and towing companies (Expo 58) |
| `callusta-backoffice/` | Landing page, fleet dashboard and the AI/push API (Next.js 16) |
| `callusta-backoffice/supabase/migrations/` | Database schema, access rules and job RPCs |
| `callusta-backoffice/supabase/tests/database/` | pgTAP tests for those rules |
| `e2e/` | Whole-system test: both apps against one database |
| `.claude/agents/` | Roles: researcher, coder, tester, reviewer, integrator |
| `docs/agents/PROTOCOL.md` | How the roles hand work to each other |
| `docs/superpowers/specs/`, `docs/superpowers/plans/` | Specs and the plans made from them |
| `docs/adr/` | Architecture decisions |

Read the `AGENTS.md` inside an app before changing it: both frameworks are newer
than most training data.

## Rules that are easy to break

- **The database decides.** Prices and job status change through RPCs
  (`claim_job`, `submit_quote`, `accept_quote`, `decline_quote`,
  `rpc_fleet_decide_job`). Direct writes are limited by `guard_job_update`
  (`20261217200100_job_status_guard`, once 0032). Do not add a policy that lets a client write them.
- **Check the role, not only the id.** Fleet drivers share `fleet_id` with
  their manager.
- **Never edit a migration that is on `main`.** Add a new one named by timestamp
  (`supabase migration new <name>`), with a pgTAP test that fails without it.
- **The plate is personal data.** A job carries type, make, model and year only;
  the plate is read from `vehicles` by the provider who has the job.
- **Two data layers.** Demo (`demoDb.ts`, `lib/demo/`) and real (Supabase) sit
  behind one interface. Screens use the repository, never `demoDb` directly.
- **AI output is a draft.** The driver always confirms. The model has no field
  for a price. Personal data is masked before the call.
- **All five languages** (tr, en, ar, ru, fa) get every new text key; a missing
  key is a type error.
- **No money moves in the app** (`docs/adr/004-cash-at-launch.md`).
- The service-role key is server-only.

## Check your work

```bash
cd callusta-app        && npm run typecheck && npm test
cd callusta-backoffice && npm run lint && npm run typecheck && npm test && NEXT_PUBLIC_DEMO=1 npm run build
cd callusta-backoffice && supabase start && supabase db reset && supabase test db   # needs Docker
cd e2e                 && npm test   # about 2 minutes; screenshots of failures in e2e/.build/failures
```
