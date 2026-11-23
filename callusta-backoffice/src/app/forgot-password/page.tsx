import Link from "next/link";
import { AuthShell, AuthTitle } from "@/components/ui";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

// Demo mode — there's no email service, so password reset isn't available.
export default async function ForgotPasswordPage() {
  const lang = await getLang();
  const t = AUTH_DICT[lang].forgot;
  return (
    <AuthShell lang={lang} next="/forgot-password">
      <AuthTitle title={t.title}>{t.sub}</AuthTitle>
      <Link href="/login" className="btn-ghost py-3">{t.back}</Link>
    </AuthShell>
  );
}
