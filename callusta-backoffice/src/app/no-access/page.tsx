import { AuthShell, AuthTitle } from "@/components/ui";
import { signOut } from "@/lib/auth/sign-out";
import { getLang } from "../get-lang";
import { AUTH_DICT } from "../auth-i18n";

export default async function NoAccessPage() {
  const lang = await getLang();
  const t = AUTH_DICT[lang].noAccess;
  return (
    <AuthShell lang={lang} next="/no-access">
      <AuthTitle title={t.title}>{t.sub}</AuthTitle>
      <form action={signOut}>
        <button type="submit" className="btn-ghost w-full py-3">{t.signOut}</button>
      </form>
    </AuthShell>
  );
}
