"use client";

import { useActionState } from "react";
import { requestReset } from "./actions";
import { AUTH_DICT } from "../auth-i18n";
import type { Lang } from "../landing-i18n";

export function ForgotForm({ lang }: { lang: Lang }) {
  const t = AUTH_DICT[lang];
  const [state, formAction, pending] = useActionState(requestReset, { ok: false, error: false });
  return (
    <form action={formAction} className="mb-4 flex flex-col gap-4">
      <label className="text-xs font-semibold">
        {t.email}
        <input name="email" type="email" required autoComplete="email" className="field" />
      </label>
      {state.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800" role="status">{t.forgot.sent}</p>}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{t.forgot.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary py-3 text-base">
        {pending ? t.forgot.submitting : t.forgot.submit}
      </button>
    </form>
  );
}
