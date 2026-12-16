import Link from "next/link";
import { AuthShell, AuthTitle } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";
import { ForgotForm } from "./ForgotForm";

// Demo mode has no email service, so reset is only offered when Supabase is configured.
export default async function ForgotPasswordPage() {
  const lang = await getLang();
  const live = isSupabaseConfigured();
  const t = AUTH_DICT[lang].forgot;
  return (
    <AuthShell lang={lang} next="/forgot-password">
      <AuthTitle title={t.title}>{live ? t.liveSub : t.sub}</AuthTitle>
      {live && <ForgotForm lang={lang} />}
      <Link href="/login" className="btn-ghost py-3">{t.back}</Link>
    </AuthShell>
  );
}
