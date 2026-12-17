// Demo mode = Supabase env unset. NEXT_PUBLIC_* are inlined at build time, so
// this works in proxy, server and browser code alike.
// In production the demo is opt-in (NEXT_PUBLIC_DEMO=1): a missing env must fail loudly,
// never silently serve the in-memory demo with its seeded passwords.
export function assertDemoAllowed(): void {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_DEMO !== "1") {
    throw new Error("Supabase env is missing in production (set NEXT_PUBLIC_DEMO=1 only for a deliberate demo build)");
  }
}

export function isPublicDemoBuild(): boolean {
  return process.env.NEXT_PUBLIC_DEMO === "1";
}

export function isSupabaseConfigured(): boolean {
  if (isPublicDemoBuild()) return false;
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (configured) return true;
  assertDemoAllowed();
  return false;
}

// Public origin for auth redirects (OAuth, email links). Never derived from request
// headers (spoofable): production requires NEXT_PUBLIC_SITE_URL, so this throws if unset.
export function siteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL;
  if (url) return url.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("NEXT_PUBLIC_SITE_URL is required in production");
  return "http://localhost:3000";
}
