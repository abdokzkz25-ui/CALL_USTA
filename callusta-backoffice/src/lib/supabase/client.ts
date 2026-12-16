import { createBrowserClient } from "@supabase/ssr";

// Browser client (session kept in cookies so the server reads the same one).
// Publishable/anon key only — never the service-role key here.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
