# ADR-003: Postgres outbox for events, no message broker

Status: Accepted (migration 0025, production plan section 1)

## Context

Side effects such as push notifications must follow job changes reliably, without a broker to operate. A direct call from a trigger to an HTTP endpoint can be lost if the call fails after the transaction commits.

## Decision

Write each event to `public.domain_events` (id, type, aggregate_id, payload, created_at, processed_at) in the same transaction as the change, from triggers or security definer RPCs. A pg_net webhook or cron calls a Next.js route, which reads unprocessed rows and sets `processed_at`.

- RLS is on with no policies, and anon/authenticated have no grants. Only the service role reads it.
- A partial index on `created_at where processed_at is null` keeps the worker scan small.
- A pg_cron job deletes processed rows after 7 days.

## Consequences

- The event and the data change commit or fail together. No broker, no new dependency.
- Delivery is at least once. Consumers must be idempotent (for example, key push sends on the event id).
- Polling adds latency of seconds, fine for push, wrong for live location. That uses Realtime Broadcast instead.
- If pg_cron is not available, rows are never cleaned and the table grows (see runbook).
- Revisit if event volume or latency needs outgrow one Postgres.
