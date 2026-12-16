import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, siteUrl } from "@/lib/supabase/config";
import { roleHome } from "@/lib/auth/role-home";
import type { Role } from "@/lib/auth/profile";

// OAuth / email-link landing: exchange the PKCE code for a session, then route.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  if (!isSupabaseConfigured()) return NextResponse.redirect(`${origin}/login`);
  const base = siteUrl();
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const supabase = await createClient();
  const { data, error } = code ? await supabase.auth.exchangeCodeForSession(code) : { data: null, error: true };
  if (error || !data?.user) return NextResponse.redirect(`${base}/login?error=auth`);

  const { data: p } = await supabase.from("profiles").select("role, role_chosen").eq("id", data.user.id).single();
  if (!p?.role_chosen) return NextResponse.redirect(`${base}/onboarding/role`);
  // Same-site relative paths only (no open redirect).
  if (next && next.startsWith("/") && !next.startsWith("//")) return NextResponse.redirect(base + next);
  return NextResponse.redirect(base + roleHome(p.role as Role));
}
