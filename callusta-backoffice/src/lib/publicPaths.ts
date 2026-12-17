// Paths the proxy lets through without a session cookie.
// /api/agents is called by the phone app (bearer-JWT guard in src/lib/agents/guard.ts);
// /api/push is called by Postgres (pg_net) and guarded by its x-push-secret header.
const PUBLIC_PATHS = ["/login", "/signup", "/forgot-password", "/auth", "/kvkk", "/hesap", "/api/agents", "/api/push", "/fleet-trucks-template.csv"];

// "/" is the public landing page — exact match, or every path would be public.
export function isPublicPath(pathname: string): boolean {
  return pathname === "/" || PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}
