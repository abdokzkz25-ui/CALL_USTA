import { notFound } from "next/navigation";
import { AuthShell, AuthTitle } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";
import { ResetForm } from "./ResetForm";

// Not public: proxy.ts only lets a user with the recovery session (from /auth/callback) in.
export default async function ResetPasswordPage() {
  if (!isSupabaseConfigured()) notFound();
  const lang = await getLang();
  const t = AUTH_DICT[lang].resetPw;
  return (
    <AuthShell lang={lang} next="/reset-password">
      <AuthTitle title={t.title}>{t.sub}</AuthTitle>
      <ResetForm lang={lang} />
    </AuthShell>
  );
}
