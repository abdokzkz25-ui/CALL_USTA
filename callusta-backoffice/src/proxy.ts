import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/demo/constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { updateSession } from "@/lib/supabase/proxy-session";
import { isPublicPath } from "@/lib/publicPaths";

// A redirect must carry the session cookies Supabase just refreshed, or the new tokens are lost.
function redirectWithCookies(url: URL, from: NextResponse) {
  const res = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

// Next.js 16 renamed `middleware.ts` to `proxy.ts` (same mechanism, new
// file/export name). Coarse gate only (signed in / not) — which *role* may
// enter a section is checked in that section's layout.tsx (requireRole).
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = isPublicPath(pathname);
  // Supabase configured: its session is the only login (the demo cookie is ignored).
  let response = NextResponse.next();
  let signedIn = request.cookies.has(SESSION_COOKIE);
  if (isSupabaseConfigured()) {
    const s = await updateSession(request);
    response = s.response;
    signedIn = Boolean(s.user);
  }
  if (!signedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return redirectWithCookies(url, response);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
