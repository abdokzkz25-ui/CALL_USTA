"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn } from "./actions";
import { AuthShell, AuthTitle } from "@/components/ui";
import { PasswordField } from "@/components/PasswordField";
import { AUTH_DICT } from "../auth-i18n";
import type { Lang } from "../landing-i18n";

export function LoginForm({ lang }: { lang: Lang }) {
  const t = AUTH_DICT[lang];
  const [state, formAction, pending] = useActionState<{ error: string | null }, FormData>(
    signIn,
    { error: null }
  );

  return (
    <AuthShell lang={lang} next="/login">
      <AuthTitle title={t.login.title}>{t.login.sub}</AuthTitle>
      <p className="mb-6 flex gap-2 rounded-xl border border-signal/30 bg-signal/8 px-3.5 py-2.5 text-xs leading-relaxed">
        <span className="mt-1 size-2 shrink-0 rounded-full bg-signal" />
        <span><strong>{t.login.demoMode}</strong>{t.login.demo}</span>
      </p>

      <form action={formAction} className="flex flex-col gap-4">
        <label className="text-xs font-semibold">
          {t.email}
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="text-xs font-semibold">
          {t.password}
          <PasswordField autoComplete="current-password" show={t.show} hide={t.hide} />
        </label>

        <Link href="/forgot-password" className="-mt-2 self-end text-xs font-medium text-muted hover:text-ink">
          {t.login.forgot}
        </Link>

        {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}

        <button type="submit" disabled={pending} className="btn-primary py-3 text-base">
          {pending ? t.login.submitting : t.login.submit}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        {t.login.newFleet}{" "}
        <Link href="/hesap?tur=filo" className="font-semibold text-accent-dark hover:underline">{t.login.createAccount}</Link>
      </p>
    </AuthShell>
  );
}
