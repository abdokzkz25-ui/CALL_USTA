# ADR-002: Host the web app on Cloudflare Workers

Status: Hosting decision accepted; vinext build and local Worker route smoke checks pass; remote deployment awaits the account's `workers.dev` subdomain and Auth redirect setup.
Updated 2026-10-25.

## Context

The Next.js 16 app is the BFF and the back office. The owner selected Cloudflare Workers and does not plan to buy a custom domain. The account is authenticated and the project has a vinext Worker configuration, but no Worker has been deployed and the account's `workers.dev` subdomain is not yet known.

Verified facts:
- Workers Free: 100,000 requests per day, 10 ms CPU per request, and a 64 MiB uncompressed bundle limit with no compressed limit. The older "3 MB" figure was wrong.
- Cloudflare's current Next.js guide recommends vinext, which is in beta. The compatibility check reported 91%; the bundle builds and local Worker route checks pass, but hosted runtime behavior remains unverified.
- Cloudflare still documents OpenNext as an alternative for applications with vinext compatibility gaps. OpenNext supports Next.js 16, but its Windows support is not guaranteed; CI runs on Linux.
- A `workers.dev` subdomain is available without a custom domain, but Cloudflare describes it as intended for personal or hobby projects that are not business-critical. Its URL is public unless access controls are configured.
- Cloudflare commercial-use terms for this deployment remain unverified. Do not describe commercial use as approved until reviewed.

## Decision

Use the account's `workers.dev` URL for the initial hosted test; do not purchase a domain. Continue with vinext while local tests pass; use OpenNext only if hosted runtime testing exposes an incompatibility. Before deployment, set the final `NEXT_PUBLIC_SITE_URL` and matching Supabase Auth URLs, then verify the hosted login flow. The initial Worker configuration keeps demo and AI features disabled and does not upload service-role, Groq, or push secrets.

## Consequences

- No custom-domain purchase is needed for the initial test. The `workers.dev` URL is public by default; configure access restrictions if the deployment is not meant for anyone to visit.
- `workers.dev` is not Cloudflare's recommended target for a business-critical production site. Revisit the no-domain decision before commercial launch.
- 100,000 requests per day is the ceiling. Realtime and PostgREST traffic goes straight to Supabase, so it does not count.
- The local Worker preview confirms login and signup render and unauthenticated fleet access redirects to login; the hosted auth/session flow still needs testing.
- The Worker is configured with an AWS Frankfurt placement hint (`aws:eu-central-1`) for the Supabase project; local preview does not validate production latency or placement.
- The remaining Cloudflare prerequisite is the account's `workers.dev` subdomain. Do not store credentials in the repo or chat.
