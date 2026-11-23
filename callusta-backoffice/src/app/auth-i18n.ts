import type { Lang } from "./landing-i18n";

// Copy for the auth pages (login, forgot-password, no-access), Turkish
// (default) and English. Typed against `tr`, so a
// missing English string is a compile error. No server-only imports: the
// login form is a client component.

const tr = {
  language: "Dil",
  shell: {
    tagline: "Filo paneli",
    home: "← Ana sayfa",
    kvkk: "KVKK Aydınlatma Metni",
    cardPending: "Onayınızı bekleyen",
    cardJobs: "2 iş",
    cardCategory: "Elektrik",
    vat: "KDV dahil",
    approve: "Onayla",
    headline1: "Hiçbir iş ",
    headlineAccent: "onayınız olmadan",
    headline2: " ilerlemez.",
    points: ["Usta yola çıkmadan önce KDV dahil fiyat", "Tır, kategori ve usta bazında harcama", "Her onay kayıtlı: kim, ne zaman, ne kadar"],
  },
  email: "E-posta",
  password: "Şifre",
  show: "Göster",
  hide: "Gizle",
  login: {
    title: "Tekrar hoş geldiniz",
    sub: "Filo paneline giriş yapın. Şoför ve ustalar Usta Çağır uygulamasını kullanır.",
    demoMode: "Demo modu",
    demo: " · büyük filo: marmara@demo.callusta · küçük filo: manager@demo.callusta · şifre demo1234",
    forgot: "Şifremi unuttum",
    submitting: "Giriş yapılıyor…",
    submit: "Giriş yap",
    newFleet: "Yeni filo musunuz?",
    createAccount: "Filo hesabı talep edin",
    error: "E-posta veya şifre hatalı.",
  },
  forgot: {
    title: "Şifrenizi sıfırlayın",
    sub: "Demo modunda şifre sıfırlama kullanılamıyor. manager@demo.callusta / demo1234 ile giriş yapın veya filo hesabı talep edin.",
    back: "← Girişe dön",
  },
  noAccess: {
    title: "Bu hesap filo paneli için değil",
    sub: "Şoför ve usta hesapları burada değil, Usta Çağır uygulamasında kullanılır. Destek ve yönetici hesapları için de burada henüz bir sayfa yok — o portal ayrı bir uygulama olarak yeniden hazırlanıyor. Filo yöneticisiyseniz ve bir hata olduğunu düşünüyorsanız yöneticiyle iletişime geçin.",
    signOut: "Çıkış yap",
  },
};

export type AuthDict = typeof tr;

const en: AuthDict = {
  language: "Language",
  shell: {
    tagline: "Fleet panel",
    home: "← Home",
    kvkk: "Privacy Notice (KVKK)",
    cardPending: "Awaiting your approval",
    cardJobs: "2 jobs",
    cardCategory: "Electrical",
    vat: "VAT incl.",
    approve: "Approve",
    headline1: "No job moves ",
    headlineAccent: "without your approval",
    headline2: ".",
    points: ["VAT-inclusive price before the mechanic sets off", "Spend by truck, category and mechanic", "Every approval logged: who, when, how much"],
  },
  email: "Email",
  password: "Password",
  show: "Show",
  hide: "Hide",
  login: {
    title: "Welcome back",
    sub: "Sign in to the fleet panel. Drivers and mechanics use the Usta Çağır app.",
    demoMode: "Demo mode",
    demo: " · large fleet: marmara@demo.callusta · small fleet: manager@demo.callusta · password demo1234",
    forgot: "Forgot password",
    submitting: "Signing in…",
    submit: "Sign in",
    newFleet: "New fleet?",
    createAccount: "Request a fleet account",
    error: "Wrong email or password.",
  },
  forgot: {
    title: "Reset your password",
    sub: "Password reset isn't available in demo mode. Sign in with manager@demo.callusta / demo1234 or request a fleet account.",
    back: "← Back to sign in",
  },
  noAccess: {
    title: "This account isn't for the fleet panel",
    sub: "Driver and mechanic accounts are used in the Usta Çağır app, not here. There's no page here yet for support and admin accounts either — that portal is being rebuilt as a separate app. If you're a fleet manager and think this is a mistake, contact your administrator.",
    signOut: "Sign out",
  },
};

export const AUTH_DICT: Record<Lang, AuthDict> = { tr, en };
