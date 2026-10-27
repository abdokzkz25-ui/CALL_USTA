import { AuthShell, AuthTitle } from "@/components/ui";
import { signOut } from "@/lib/auth/sign-out";

export default function NoAccessPage() {
  return (
    <AuthShell>
      <AuthTitle title="Bu hesap filo paneli için değil">
        Şoför ve usta hesapları burada değil, Usta Çağır uygulamasında kullanılır. Destek ve yönetici
        hesapları için de burada henüz bir sayfa yok — o portal ayrı bir uygulama olarak yeniden
        hazırlanıyor. Filo yöneticisiyseniz ve bir hata olduğunu düşünüyorsanız yöneticiyle iletişime geçin.
      </AuthTitle>
      <form action={signOut}>
        <button type="submit" className="btn-ghost w-full py-3">Çıkış yap</button>
      </form>
    </AuthShell>
  );
}
