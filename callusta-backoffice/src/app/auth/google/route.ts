import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, siteUrl } from "@/lib/supabase/config";

// Starts Google OAuth (PKCE verifier is stored in cookies by the server client).
export async function GET(request: Request) {
  const { origin } = new URL(request.url);
  if (!isSupabaseConfigured()) return NextResponse.redirect(`${origin}/login`);
  const { data, error } = await (await createClient()).auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl()}/auth/callback` },
  });
  return NextResponse.redirect(error || !data.url ? `${origin}/login?error=oauth` : data.url);
}
