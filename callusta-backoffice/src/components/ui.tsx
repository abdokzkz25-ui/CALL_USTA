import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/lib/auth/sign-out";
import { LanguageSwitcher } from "@/app/LanguageSwitcher";
import type { Lang } from "@/app/landing-i18n";
import { FLEET_DICT } from "@/app/fleet/fleet-i18n";
import { AUTH_DICT } from "@/app/auth-i18n";

/** The Usta Çağır mark: location pin (ink) + truck cab + orange wrench tip,
 * green ring = "help is here". Same artwork as public/brand/usta-cagir-mark.svg
 * and app/icon.svg; inline so it stays crisp and needs no request. */
export function BrandMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  // Web version of the mark: same geometry as the flat icon, plus shading,
  // a highlight and a "live signal" sweep on the green ring (globals.css
  // .uc-sweep; stops under reduced motion). Gradient ids are fixed — every
  // copy on a page defines them identically, so duplicates are harmless.
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`uc-mark ${className}`} aria-hidden>
      <defs>
        <linearGradient id="uc-pin" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#3a332a" />
          <stop offset="0.55" stopColor="#1b1814" />
          <stop offset="1" stopColor="#0d0b09" />
        </linearGradient>
        <linearGradient id="uc-wrench" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff8a3d" />
          <stop offset="1" stopColor="#d6531c" />
        </linearGradient>
        <linearGradient id="uc-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3fd18c" />
          <stop offset="1" stopColor="#1f9d63" />
        </linearGradient>
      </defs>
      <path d="M32 2.5C19.3 2.5 9 12.6 9 25.1c0 11.3 9.3 20.9 16.5 28.3L32 60.2l6.5-6.8C45.7 46 55 36.4 55 25.1 55 12.6 44.7 2.5 32 2.5z" fill="url(#uc-pin)" />
      <path d="M14 18.5A20 20 0 0 1 32 5.6" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19.4 36.4A16.6 16.6 0 1 1 44.6 36.4" fill="none" stroke="url(#uc-ring)" strokeWidth="2.8" strokeLinecap="round" />
      <path className="uc-sweep" d="M19.4 36.4A16.6 16.6 0 1 1 44.6 36.4" fill="none" stroke="#b9ffd9" strokeWidth="2.8" strokeLinecap="round" pathLength="100" strokeDasharray="10 90" />
      <g fill="#faf8f3">
        <path d="M23 15.4c0-2.2 1.7-4 3.9-4h10.2c2.2 0 3.9 1.8 3.9 4V31.6H23z" />
        <rect x="20.2" y="17.6" width="2" height="5" rx="1" />
        <rect x="41.8" y="17.6" width="2" height="5" rx="1" />
        <rect x="28.9" y="31" width="6.2" height="12.4" rx="1.2" />
      </g>
      <rect x="25" y="14" width="14" height="6.2" rx="1.4" fill="#1b1814" />
      <rect x="27.6" y="23.2" width="8.8" height="1.6" rx=".8" fill="#1b1814" />
      <rect x="27.6" y="26.4" width="8.8" height="1.6" rx=".8" fill="#1b1814" />
      <rect x="24.6" y="22.8" width="2.2" height="1.8" rx=".9" fill="#ea5a1a" />
      <rect x="37.2" y="22.8" width="2.2" height="1.8" rx=".9" fill="#ea5a1a" />
      <path d="M27.9 35.8A11 11 0 0 0 22.5 51.5L32 62.6 41.5 51.5A11 11 0 0 0 36.1 35.8V41.8L32 45 27.9 41.8z" fill="url(#uc-wrench)" stroke="#faf8f3" strokeWidth="1.4" strokeLinejoin="round" paintOrder="stroke" />
      <path d="M24.6 46.5a8 8 0 0 1 2.4-6.2" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/** Mark + wordmark. `tagline` adds the small line under the name (landing header). */
export function Logo({ size = 36, dark = false, tagline }: { size?: number; dark?: boolean; tagline?: string }) {
  const big = size >= 44;
  return (
    <Link href="/" className="uc-logo group flex items-center gap-2.5" aria-label="Usta Çağır">
      <BrandMark size={size} className={dark ? "drop-shadow-[0_6px_18px_rgba(214,83,28,0.35)]" : "drop-shadow-[0_4px_8px_rgba(27,24,20,0.18)]"} />
      <span className="flex flex-col leading-none">
        <span className={`${big ? "text-2xl" : "text-lg"} font-extrabold tracking-tight ${dark ? "text-white" : "text-ink"}`}>
          Usta <span className="text-accent">Çağır</span>
        </span>
        {tagline && (
          <span className={`mt-1 text-[10px] font-bold tracking-[0.18em] uppercase ${dark ? "text-white/55" : "text-muted"}`}>{tagline}</span>
        )}
      </span>
    </Link>
  );
}

/** Header for signed-in pages: logo, context (fleet name / user), language, sign out. */
export function AppHeader({ title, user, lang = "tr", next }: { title?: string; user?: string | null; lang?: Lang; next?: string }) {
  const t = FLEET_DICT[lang];
  return (
    <header className="sticky top-0 z-[1100] border-b border-panel-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={32} />
          {title && (
            <span className="hidden truncate border-l border-panel-line pl-3 text-sm font-semibold text-muted sm:block">{title}</span>
          )}
        </div>
        <div className="flex items-center gap-3 text-sm text-muted">
          {user && <span className="hidden max-w-48 truncate sm:block">{user}</span>}
          {next && <LanguageSwitcher lang={lang} label={t.language} next={next} />}
          <form action={signOut}>
            <button type="submit" className="rounded-lg border border-line px-3 py-1.5 font-medium text-ink transition hover:bg-panel">
              {t.signOut}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

/** Split layout for login / forgot-password / no-access: a calm form
 * on paper, and (lg+) the roadside photo with a floating approval card.
 * `next` = this page's path, so the language switch returns here. */
export function AuthShell({ children, lang, next }: { children: React.ReactNode; lang: Lang; next: string }) {
  const t = AUTH_DICT[lang].shell;
  return (
    <main lang={lang} className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-start justify-between gap-3">
          <Logo size={44} tagline={t.tagline} />
          <LanguageSwitcher lang={lang} label={AUTH_DICT[lang].language} next={next} />
        </div>
        <div className="auth-in mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <Link href="/" className="hover:text-ink">{t.home}</Link>
          <Link href="/kvkk" className="hover:text-ink">{t.kvkk}</Link>
        </p>
      </div>

      <aside className="relative hidden overflow-hidden bg-[#16130f] lg:block" aria-hidden>
        <Image src="/images/roadside.webp" alt="" fill priority sizes="55vw" className="auth-photo object-cover object-[65%_50%]" />
        <div className="absolute inset-0 bg-linear-to-t from-[#16130f] via-[#16130f]/40 to-[#16130f]/10" />
        <div className="auth-card absolute top-16 right-12 w-64 rounded-2xl bg-white/95 p-4 text-ink shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">{t.cardPending}</span>
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-bold text-accent-dark">{t.cardJobs}</span>
          </div>
          <div className="mt-2 text-sm font-semibold">{t.cardCategory} · <span className="font-mono">34 ABC 123</span></div>
          <div className="text-xl font-extrabold tracking-tight">₺5.000 – ₺8.500</div>
          <div className="text-[11px] text-muted">{t.vat}</div>
          <div className="mt-3 rounded-lg bg-accent py-1.5 text-center text-sm font-semibold text-white">{t.approve}</div>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="max-w-md text-3xl leading-tight font-extrabold tracking-tight">
            {t.headline1}<span className="text-accent">{t.headlineAccent}</span>{t.headline2}
          </p>
          <ul className="mt-5 space-y-2 text-sm text-white/80">
            {t.points.map((x) => (
              <li key={x} className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded-full bg-signal text-[11px] font-bold">✓</span>
                {x}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </main>
  );
}

/** Title + subtitle block at the top of an auth form. */
export function AuthTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      {children && <p className="mt-2 text-sm leading-relaxed text-muted">{children}</p>}
    </div>
  );
}
