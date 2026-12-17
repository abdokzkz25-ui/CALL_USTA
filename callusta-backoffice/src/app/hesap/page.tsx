import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { AccountForm } from "./account-form";
import { isAccountType } from "./types";
import { isPublicDemoBuild } from "@/lib/supabase/config";
import { getProfile } from "@/lib/auth/profile";
import { AUTH_DICT } from "../auth-i18n";
import { getLang } from "../get-lang";
import styles from "./hesap.module.css";

export const metadata: Metadata = { title: "Hesap açın · Usta Çağır" };

export default async function HesapPage({ searchParams }: {
  searchParams: Promise<{ tur?: string | string[] }>;
}) {
  if (isPublicDemoBuild()) {
    return (
      <div className={styles.shell + " min-h-screen bg-paper text-ink"}>
        <header className="border-b border-panel-line">
          <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-6 py-3.5">
            <Logo size={34} />
            <Link href="/login" className="inline-flex min-h-11 items-center font-bold text-accent-dark underline hover:text-ink">Demo girişine dön</Link>
          </div>
        </header>
        <main className="mx-auto max-w-[760px] px-6 pt-14 pb-20">
          <h1 className="text-3xl font-black">Tanıtım sürümü</h1>
          <p className="mt-4 text-muted">Bu ortam yalnızca kurgusal demo verisi gösterir. Hesap kaydı ve iletişim başvurusu kapalıdır; kişisel bilgi girmeyin.</p>
        </main>
      </div>
    );
  }
  const { tur } = await searchParams;
  const type = isAccountType(tur) ? tur : "filo";
  const dict = AUTH_DICT[await getLang()];
  const t = dict.hesap;
  const signedIn = !!(await getProfile());
  const pw = { label: dict.password, hint: t.fleetPasswordHint, show: dict.show, hide: dict.hide, signedInNote: t.fleetSignedIn };
  return (
    <div className={styles.shell + " min-h-screen bg-paper text-ink"}>
      <header className="border-b border-panel-line">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-6 py-3.5">
          <Logo size={34} />
          <p className="m-0 text-sm text-muted">Hesabınız var mı? <Link href="/login" className="inline-flex min-h-11 items-center font-bold text-accent-dark underline hover:text-ink">Giriş yapın</Link></p>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] px-6 pt-14 pb-20">
        <p className="text-[13px] font-extrabold tracking-[0.16em] text-accent-dark uppercase">Adım 1 / 2</p>
        <h1 className="mt-2.5 text-[44px] leading-[1.02] font-black tracking-[-0.04em] sm:text-[52px]">Siz kimsiniz?</h1>
        <p className="mt-3 text-[17px] text-muted">Hesabınız buna göre açılır. Daha sonra değiştirebilirsiniz.</p>
        <AccountForm key={type} initialType={type} signedIn={signedIn} pw={pw} />
      </main>
    </div>
  );
}
