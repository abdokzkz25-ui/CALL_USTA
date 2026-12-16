"use client";

import { useActionState } from "react";
import { setPassword } from "./actions";
import { PasswordField } from "@/components/PasswordField";
import { AUTH_DICT } from "../auth-i18n";
import type { Lang } from "../landing-i18n";

export function ResetForm({ lang }: { lang: Lang }) {
  const t = AUTH_DICT[lang];
  const [state, formAction, pending] = useActionState<{ error: string | null }, FormData>(setPassword, { error: null });
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="text-xs font-semibold">
        {t.password}
        <PasswordField autoComplete="new-password" minLength={8} show={t.show} hide={t.hide} />
      </label>
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary py-3 text-base">
        {pending ? t.resetPw.submitting : t.resetPw.submit}
      </button>
    </form>
  );
}
