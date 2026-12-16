"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signUp } from "./actions";
import { AuthShell, AuthTitle } from "@/components/ui";
import { PasswordField } from "@/components/PasswordField";
import { AUTH_DICT } from "../auth-i18n";
import type { Lang } from "../landing-i18n";

export function SignupForm({ lang }: { lang: Lang }) {
  const t = AUTH_DICT[lang];
  const [state, formAction, pending] = useActionState<{ error: string | null; success: boolean }, FormData>(
    signUp,
    { error: null, success: false }
  );

  if (state.success) {
    return (
      <AuthShell lang={lang} next="/signup">
        <AuthTitle title={t.signup.checkTitle}>{t.signup.checkSub}</AuthTitle>
        <Link href="/login" className="btn-ghost py-3">{t.forgot.back}</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell lang={lang} next="/signup">
      <AuthTitle title={t.signup.title}>{t.signup.sub}</AuthTitle>
      <a href="/auth/google" className="btn-ghost mb-4 w-full py-3 text-center">{t.google}</a>
      <p className="mb-4 text-center text-xs text-muted">{t.or}</p>
      <form action={formAction} className="flex flex-col gap-4">
        <label className="text-xs font-semibold">
          {t.email}
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="text-xs font-semibold">
          {t.password}
          <PasswordField autoComplete="new-password" minLength={8} show={t.show} hide={t.hide} />
          <span className="mt-1 block font-normal text-muted">{t.signup.passwordHint}</span>
        </label>
        {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}
        <button type="submit" disabled={pending} className="btn-primary py-3 text-base">
          {pending ? t.signup.submitting : t.signup.submit}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        {t.signup.haveAccount}{" "}
        <Link href="/login" className="font-semibold text-accent-dark hover:underline">{t.signup.signIn}</Link>
      </p>
    </AuthShell>
  );
}
