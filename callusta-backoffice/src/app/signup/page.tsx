"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signUp } from "./actions";
import { AuthShell, AuthTitle } from "@/components/ui";
import { PasswordField } from "@/components/PasswordField";

export default function SignupPage() {
  const [state, formAction, pending] = useActionState<{ error: string | null; success: boolean }, FormData>(
    signUp,
    { error: null, success: false }
  );

  if (state.success) {
    return (
      <AuthShell>
        <div className="mb-5 grid size-14 place-items-center rounded-full bg-signal text-2xl font-bold text-white">✓</div>
        <AuthTitle title="Hesap oluşturuldu">
          Şimdi giriş yapın; doğrudan &quot;Filonuzu oluşturun&quot; sayfasına yönlendirileceksiniz.
        </AuthTitle>
        <Link href="/login" className="btn-primary py-3 text-base">Giriş yap</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <AuthTitle title="Filo hesabı oluşturun">
        Şoförlerini Usta Çağır&apos;a kaydeden nakliye firmaları için. İki dakika sürer.
      </AuthTitle>

      <form action={formAction} className="flex flex-col gap-4">
        <label className="text-xs font-semibold">
          E-posta
          <input name="email" type="email" required autoComplete="email" className="field" />
        </label>
        <label className="text-xs font-semibold">
          Şifre
          <PasswordField autoComplete="new-password" minLength={6} />
          <span className="mt-1 block font-normal text-muted">En az 6 karakter</span>
        </label>

        {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{state.error}</p>}

        <button type="submit" disabled={pending} className="btn-primary mt-2 py-3 text-base">
          {pending ? "Hesap oluşturuluyor…" : "Devam et"}
        </button>
        <p className="text-xs leading-relaxed text-muted">
          Devam ederek <Link href="/kvkk" className="underline hover:text-ink">KVKK Aydınlatma Metni</Link>&apos;ni okuduğunuzu kabul edersiniz.
        </p>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Zaten hesabınız var mı?{" "}
        <Link href="/login" className="font-semibold text-accent-dark hover:underline">Giriş yapın</Link>
      </p>
    </AuthShell>
  );
}
