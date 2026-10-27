import Link from "next/link";
import { AuthShell, AuthTitle } from "@/components/ui";

// Demo mode — there's no email service, so password reset isn't available.
export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <AuthTitle title="Şifrenizi sıfırlayın">
        Demo modunda şifre sıfırlama kullanılamıyor. manager@demo.callusta / demo1234 ile giriş yapın
        veya yeni bir hesap oluşturun.
      </AuthTitle>
      <Link href="/login" className="btn-ghost py-3">← Girişe dön</Link>
    </AuthShell>
  );
}
