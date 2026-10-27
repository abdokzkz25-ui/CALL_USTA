"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn } from "./actions";
import { AuthShell, AuthTitle } from "@/components/ui";
import { PasswordField } from "@/components/PasswordField";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState<{ error: string | null }, FormData>(
    signIn,
    { error: null }
  );

  return (
    <AuthShell>
      <AuthTitle title="Tekrar hoş geldiniz">
        Filo paneline giriş yapın. Şoför ve ustalar Usta Çağır uygulamasını kullanır.
      </AuthTitle>
      <p className="mb-6 flex gap-2 rounded-xl border border-signal/30 bg-signal/8 px-3.5 py-2.5 text-xs leading-relaxed">
        <span className="mt-1 size-2 shrink-0 rounded-full bg-signal" />
        <span><strong>Demo modu</strong> · manager@demo.callusta / demo1234</span>
      </p>

      <form action={formAction} className="flex flex-col gap-4">
        <label className="text-xs font-semibold">
          E-posta
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="text-xs font-semibold">
          Şifre
          <PasswordField autoComplete="current-password" />
        </label>

        <Link href="/forgot-password" className="-mt-2 self-end text-xs font-medium text-muted hover:text-ink">
          Şifremi unuttum
        </Link>

        {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}

        <button type="submit" disabled={pending} className="btn-primary py-3 text-base">
          {pending ? "Giriş yapılıyor…" : "Giriş yap"}
        </button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Yeni filo musunuz?{" "}
        <Link href="/signup" className="font-semibold text-accent-dark hover:underline">Filo hesabı oluşturun</Link>
      </p>
    </AuthShell>
  );
}
