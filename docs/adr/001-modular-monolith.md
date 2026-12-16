# ADR-001: Modular monolith on Supabase + one Next.js BFF

Status: Accepted (production plan, 2026-12-13)

## Context

One or two developers, a near-zero budget, and a product that needs auth, a job state machine, chat, live location and a few LLM calls. The demo branch has no backend at all. Microservices, pure serverless, a message broker, and a separate FastAPI service were all considered (plan section 1).

## Decision

Three deployment units: Supabase (Postgres, RLS, Auth, Storage, Realtime), the Next.js web app that also acts as the BFF, and the Expo app.

- Clients talk to Supabase directly under RLS. Server-only work (LLM, push, payment webhooks) goes through Next.js route handlers with a Supabase JWT.
- The job state machine lives in `security definer` Postgres RPCs. Claiming a job is one atomic `UPDATE ... WHERE status='open' RETURNING`.
- Code is split into modules (identity, jobs, dispatch, location, messaging, pricing, payments, agents, reviews, fleet, admin, platform). Modules call each other only through exported functions or RPCs, enforced by an ESLint import-boundary rule.
- Hexagonal ports only at external providers: LLM, STT, payments, push, SMS, maps.

## Consequences

- Lowest cost and the fewest things to deploy and watch. Fastest path to launch.
- Business rules in SQL need migrations and RLS tests for every change. Those tests are mandatory in CI.
- Postgres is the single point of failure for the product. Free tier has no backups and pauses when idle (see runbook).
- Extract a service only if one of these happens: more than 5,000 concurrent Realtime clients or 2,000 location writes per second; LLM jobs outgrow function time limits; a payment or PCI rule forces isolation; the team passes 5 to 6 engineers.
