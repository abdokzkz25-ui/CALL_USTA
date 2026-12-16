# ADR-002: Host the web app on Cloudflare Workers, Render as fallback

Status: Accepted, pending a build test (production plan sections 4 and 8, limits verified 2026-12-13)

## Context

The Next.js 16 app is the BFF and the back office, and it must be free at launch and allowed for commercial use. Candidates: Cloudflare Workers via OpenNext, Render free, Vercel Hobby.

Verified facts:
- Workers Free: 100,000 requests per day, 10 ms CPU per request, and a 64 MiB uncompressed bundle limit with no compressed limit. The older "3 MB" figure was wrong.
- OpenNext for Cloudflare supports all Next.js 16 versions.
- Render free spins down after 15 minutes without traffic.
- Not verified: Cloudflare commercial-use terms, Render free regions (Frankfurt), Vercel Hobby commercial use. Plan treats Vercel Hobby as non-commercial, so previews only.

## Decision

Deploy to Cloudflare Workers via OpenNext (Workers Builds or `wrangler deploy`), with preview versions on pull requests. Before relying on it, build the app once and check the bundle against 64 MiB and a real LLM request against the 10 ms CPU limit (time spent waiting on `fetch` does not count as CPU).

Keep Render free (Frankfurt, if the region is confirmed) as the fallback. Pinging it with UptimeRobot avoids the 15 minute sleep.

## Consequences

- No cold starts and a free custom domain with SSL, but Node-only APIs must work under the Workers runtime. `node:crypto` use in `guard.ts` is the kind of thing to test.
- 100,000 requests per day is the ceiling. Realtime and PostgREST traffic goes straight to Supabase, so it does not count.
- Switching to Render means a plain `next start` container with no code change, but cold starts return.
- Re-read the Cloudflare terms before launch. If commercial use is not allowed, move to Render.
