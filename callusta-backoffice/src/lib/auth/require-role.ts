import { redirect } from "next/navigation";
import { getProfile, type Profile, type Role } from "./profile";
import { roleHome } from "./role-home";

/**
 * Server-side role gate for a route tree's layout.tsx. Redirects away if
 * the logged-in user's role isn't in `allowed` — this is the fine-grained
 * check; proxy.ts only checks "logged in at all" (see src/proxy.ts).
 */
export async function requireRole(...allowed: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.account_status !== "active") redirect("/login?error=account-suspended");
  if (!profile.role_chosen) redirect("/onboarding/role");
  if (!allowed.includes(profile.role)) redirect(roleHome(profile.role));
  return profile;
}
