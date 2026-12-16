import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthShell, AuthTitle } from "@/components/ui";
import { getProfile } from "@/lib/auth/profile";
import { roleHome } from "@/lib/auth/role-home";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getLang } from "../../get-lang";
import { AUTH_DICT } from "../../auth-i18n";
import { chooseRole } from "../actions";

const ROLES = ["driver", "mechanic", "towing_company"] as const;

// Fleet managers don't pick here: they use the fleet-account request (/hesap?tur=filo).
export default async function RoleOnboardingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!isSupabaseConfigured()) notFound();
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.role_chosen) redirect(roleHome(profile.role));
  const { error } = await searchParams;
  const lang = await getLang();
  const t = AUTH_DICT[lang];
  return (
    <AuthShell lang={lang} next="/onboarding/role">
      <AuthTitle title={t.onboarding.title}>{t.onboarding.sub}</AuthTitle>
      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{t.onboarding.error}</p>}
      <div className="flex flex-col gap-3">
        {ROLES.map((r) => (
          <form key={r} action={chooseRole}>
            <input type="hidden" name="role" value={r} />
            <button type="submit" className="btn-ghost w-full flex-col items-start py-3 text-left">
              <span className="font-semibold">{t.onboarding[r]}</span>
              <span className="text-xs font-normal text-muted">{t.onboarding[`${r}Sub`]}</span>
            </button>
          </form>
        ))}
      </div>
      <p className="mt-8 text-center text-sm text-muted">
        {t.login.newFleet}{" "}
        <Link href="/hesap?tur=filo" className="font-semibold text-accent-dark hover:underline">{t.login.createAccount}</Link>
      </p>
    </AuthShell>
  );
}
