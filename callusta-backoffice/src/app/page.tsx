import { existsSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { getProfile } from "@/lib/auth/profile";
import { roleHome } from "@/lib/auth/role-home";
import { Logo } from "@/components/ui";
import { CONTACT, phoneHref, whatsappHref } from "@/lib/contact";
import { DICT, isLang, type Lang } from "./landing-i18n";
import { Hero3D } from "./Hero3D";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ScrollFX } from "./ScrollFX";
import s from "./landing.module.css";

// Public landing page (proxy.ts lets "/" through without a session).
// Copy rules: no testimonials / ratings / logos / user counts, no in-app
// payment — the fleet or driver pays the provider directly. Prices are
// always shown VAT-inclusive (Turkey plan rule P-6). Copy: ./landing-i18n.ts.

/** Photo slots: drop <name>.webp / .jpg / .png into public/images/ and it appears. */
const photo = (name: string) => {
  const file = ["webp", "jpg", "png"].map((ext) => `${name}.${ext}`).find((f) => existsSync(join(process.cwd(), "public", "images", f)));
  return file ? `/images/${file}` : null;
};

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-5 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function Cross() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  );
}
function WhatsAppIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm0 18.2a8.2 8.2 0 01-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1112 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.3-.4.3-.4.8-1.4a.5.5 0 000-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.2 5.2 0 001.1 2.7 11.8 11.8 0 004.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 001.8-1.2 2.2 2.2 0 00.1-1.2c0-.1-.2-.2-.4-.3z" />
    </svg>
  );
}

const CORRIDOR = ["Tuzla", "Gebze", "Dilovası", "İzmit"];

/** 24px stroke icons for the services strip and the steps. */
const ICON_PATHS: Record<string, string[]> = {
  wrench: ["M14.5 5.5a4.5 4.5 0 00-5.7 5.7L3 17l4 4 5.8-5.8a4.5 4.5 0 005.7-5.7l-2.8 2.8-2.4-.5-.5-2.4z"],
  tow: ["M2 16V9h9v7", "M11 11h4l3 3v2h-7", "M14 6l7-3", "M21 3v6", "M5 19a2 2 0 100-4 2 2 0 000 4zM16 19a2 2 0 100-4 2 2 0 000 4z"],
  tire: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z", "M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"],
  bolt: ["M13 2L4 14h7l-1 8 9-12h-7z"],
  sos: ["M12 3L2 21h20z", "M12 10v4", "M12 17.5h.01"],
  pin: ["M12 21s7-7.6 7-12a7 7 0 10-14 0c0 4.4 7 12 7 12z", "M12 11.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z"],
  check: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M8 12.5l3 3 5-6"],
  phone: ["M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.3 1.8.6 2.7a2 2 0 01-.5 2.1L8 9.7a16 16 0 006 6l1.2-1.2a2 2 0 012.1-.5c.9.3 1.8.5 2.7.6a2 2 0 011.7 2z"],
};
function Icon({ name, className = "size-6" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
const SERVICE_ICONS = ["wrench", "tow", "tire", "bolt"];
const STEP_ICONS = ["sos", "pin", "check"];

export default async function LandingPage({ searchParams }: PageProps<"/">) {
  const q = (await searchParams).lang;
  const saved = (await cookies()).get("uc_lang")?.value;
  const lang: Lang = isLang(q) ? q : isLang(saved) ? saved : "tr";
  const t = DICT[lang];

  const profile = await getProfile();
  const panelHref = profile ? roleHome(profile.role, profile.fleet_id) : null;
  const wa = whatsappHref(t.waDefault) ?? "#iletisim";
  const waUsta = whatsappHref(t.ustas.waText) ?? "#iletisim";
  const roadside = photo("roadside") ?? "/hero.jpg";
  const ustaPhoto = photo("usta");
  // Call button: the phone line once CONTACT has a number, WhatsApp/contact until then.
  const callHref = phoneHref() ?? wa;
  const callLabel = phoneHref() ? t.nav.call : t.hero.whatsapp;

  return (
    <div lang={lang} className="flex min-h-screen flex-col">
      <div className={s.progress} aria-hidden />
      <ScrollFX revealClass={s.reveal} />
      <header className={`${s.header} fixed inset-x-0 top-0 z-40`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Logo size={52} dark tagline={t.tagline} />
          <nav className="hidden items-center gap-1 text-sm font-medium text-white/75 lg:flex" aria-label="Menu">
            <a href="#nasil" className="rounded-lg px-3 py-2 transition hover:bg-white/10 hover:text-white">{t.nav.how}</a>
            <a href="#filolar" className="rounded-lg px-3 py-2 transition hover:bg-white/10 hover:text-white">{t.nav.fleets}</a>
            <a href="#ustalar" className="rounded-lg px-3 py-2 transition hover:bg-white/10 hover:text-white">{t.nav.ustas}</a>
            <a href="#sss" className="rounded-lg px-3 py-2 transition hover:bg-white/10 hover:text-white">{t.nav.faq}</a>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher lang={lang} label={t.language} />
            <a href={callHref} className="hidden items-center gap-2 rounded-lg bg-signal px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-signal/25 transition hover:bg-signal-dark md:inline-flex">
              <Icon name="phone" className="size-4" /> {callLabel}
            </a>
            {panelHref ? (
              <Link href={panelHref} className="btn-primary py-2">{t.nav.panel}</Link>
            ) : (
              <Link href="/login" className="hidden rounded-lg border border-white/30 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 sm:inline-flex">
                {t.nav.login}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero: usta photo on the right, live cards floating over it */}
        <section className={`${s.hero} relative text-white`}>
          {ustaPhoto && (
            <div className={`${s.heroPhotoWrap} absolute inset-0 lg:left-auto lg:w-[56%]`} aria-hidden>
              <Image src={ustaPhoto} alt="" fill priority sizes="(min-width: 1024px) 56vw, 100vw" className={`${s.heroPhoto} object-cover object-[50%_22%]`} />
              <div className="absolute inset-0 bg-[#16130f]/80 lg:bg-transparent lg:bg-linear-to-r lg:from-[#16130f] lg:via-[#16130f]/35 lg:to-transparent" />
              <div className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-[#16130f] to-transparent" />
            </div>
          )}
          <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-4 pt-32 pb-16 sm:px-6 lg:min-h-[720px] lg:grid-cols-[1.05fr_1fr] lg:pt-28">
            <div className={`${s.heroCopy} relative z-10`}>
              <p className="text-sm font-bold tracking-[0.25em] text-white/60 uppercase">{t.hero.eyebrow}</p>
              <h1 className="mt-3 text-5xl leading-[0.98] font-extrabold tracking-tight uppercase sm:text-6xl lg:text-7xl">
                {t.hero.h1a}<br /><span className="text-accent">{t.hero.h1b}</span>
              </h1>
              <p className="mt-6 max-w-xl text-base text-white/75 sm:text-lg">{t.hero.lead}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                {panelHref ? (
                  <Link href={panelHref} className="btn-primary px-6 py-3 text-base">{t.nav.panel}</Link>
                ) : (
                  <Link href="/signup" className="btn-primary px-6 py-3 text-base">{t.hero.cta}</Link>
                )}
                <a href={wa} className="inline-flex items-center justify-center gap-2 rounded-lg bg-signal px-6 py-3 text-base font-semibold text-white transition hover:bg-signal-dark">
                  <WhatsAppIcon /> {t.hero.whatsapp}
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/70">
                {t.hero.ticks.map((tick) => (
                  <li key={tick} className="flex items-center gap-1.5"><Check className="size-4 text-signal" />{tick}</li>
                ))}
              </ul>
            </div>
            <div className={`${s.heroCards} relative hidden h-[520px] lg:block`} aria-hidden>
              <div className={`${s.float} w-64 p-4`} style={{ right: -8, top: 250 }}>
                <div className="flex items-center gap-2 text-xs font-semibold text-signal-dark"><span className={s.live} /> {t.scene.onTheWay}</div>
                <div className="mt-2 flex items-baseline justify-between">
                  <span className="font-bold">Mehmet Usta</span>
                  <span className="text-2xl font-extrabold tracking-tight">12 {t.scene.min}</span>
                </div>
                <div className="mt-0.5 font-mono text-xs text-muted">34 ABC 107 · D-100, Dilovası</div>
                <div className={`${s.bar} mt-3`}><i /></div>
              </div>
              <div className={`${s.float} ${s.b} w-72 p-4`} style={{ left: -40, bottom: -36 }}>
                <div className="text-xs font-semibold text-muted">{t.scene.rangeTitle}</div>
                <div className="mt-1 text-2xl font-extrabold tracking-tight">{lang === "en" ? "₺5,000 – ₺8,500" : "₺5.000 – ₺8.500"}</div>
                <div className="text-xs text-muted">{t.scene.rangeSub}</div>
                <div className="mt-3 flex gap-2">
                  <span className="flex-1 rounded-lg bg-accent py-2 text-center text-sm font-semibold text-white">{t.scene.approve}</span>
                  <span className="flex-1 rounded-lg border border-line py-2 text-center text-sm font-semibold">{t.scene.decline}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Services strip */}
        <section className="border-t border-white/10 bg-[#16130f] text-white">
          <ul className="mx-auto grid max-w-6xl px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-white/10">
            {t.services.map((sv, i) => (
              <li key={sv.t} className={`${s.reveal} flex gap-4 py-7 lg:px-5 lg:first:pl-0`}>
                <span className={`${s.svcIcon} grid size-14 shrink-0 place-items-center rounded-full border-2 border-accent/70 text-accent`}>
                  <Icon name={SERVICE_ICONS[i]} className="size-7" />
                </span>
                <span>
                  <span className="block font-bold">{sv.t}</span>
                  <span className="mt-1 block text-sm text-white/60">{sv.b}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section id="nasil" className="relative mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-6">
          <p className="text-sm font-bold tracking-wide text-accent-dark uppercase">{t.how.eyebrow}</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">{t.how.title}</h2>
          <svg className="pointer-events-none absolute inset-x-0 top-56 hidden h-24 w-full md:block" viewBox="0 0 1200 100" preserveAspectRatio="none" aria-hidden>
            <path className={s.roadDraw} d="M40 60 C 260 10, 420 90, 600 50 S 960 10, 1160 55" fill="none" stroke="#d6531c" strokeWidth="3" strokeDasharray="1200" strokeLinecap="round" />
          </svg>
          <ol className="relative mt-12 grid gap-5 md:grid-cols-3">
            {t.how.steps.map((step, i) => (
              <li key={step.title} className={`card ${s.reveal} ${s.tilt} p-7`}>
                <div className="flex items-center gap-3">
                  <span className={`${s.stepNum} grid size-11 place-items-center rounded-full bg-accent text-lg font-bold text-white`}>{i + 1}</span>
                  <span className="grid size-11 place-items-center rounded-full border border-panel-line text-ink"><Icon name={STEP_ICONS[i]} className="size-5" /></span>
                </div>
                <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* "By your side" band on the roadside photo */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className={`${s.reveal} ${s.photoBand} relative overflow-hidden rounded-3xl text-white`}>
            <Image src={roadside} alt="" fill sizes="(min-width: 1152px) 1152px, 100vw" className={`${s.kenBurns} object-cover object-[70%_50%]`} />
            <div className="absolute inset-0 bg-linear-to-r from-[#16130f]/95 via-[#16130f]/60 to-transparent" />
            <div className="relative flex h-full max-w-lg flex-col justify-center p-7 sm:p-12">
              <p className="text-sm font-bold tracking-[0.2em] text-accent uppercase">{t.band.eyebrow}</p>
              <h2 className="mt-3 text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{t.band.title}</h2>
              <p className="mt-3 text-white/75">{t.band.body}</p>
              <a href={callHref} className="mt-6 inline-flex items-center gap-2 self-start rounded-lg bg-signal px-6 py-3 font-semibold text-white transition hover:bg-signal-dark">
                <Icon name="phone" className="size-5" /> {callLabel}
              </a>
            </div>
          </div>
        </section>

        {/* Old way vs new */}
        <section className="mt-20 bg-ink text-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className={`${s.reveal} max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl`}>
              {t.compare.titleA} <span className="text-signal">{t.compare.titleB}</span>.
            </h2>
            <div className="mt-10 grid gap-5 md:grid-cols-2">
              <div className={`${s.reveal} rounded-2xl border border-white/10 bg-white/[.03] p-7`}>
                <p className="text-sm font-bold tracking-wide text-white/50 uppercase">{t.compare.oldLabel}</p>
                <ul className="mt-5 space-y-4">
                  {t.compare.old.map((x) => <li key={x} className="flex gap-3 text-white/70"><Cross />{x}</li>)}
                </ul>
              </div>
              <div className={`${s.reveal} rounded-2xl border border-signal/40 bg-signal/10 p-7`}>
                <p className="text-sm font-bold tracking-wide text-signal uppercase">{t.compare.newLabel}</p>
                <ul className="mt-5 space-y-4">
                  {t.compare.new.map((x) => <li key={x} className="flex gap-3"><Check className="text-signal" />{x}</li>)}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Fleet panel bento */}
        <section id="filolar" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-6">
          <p className="text-sm font-bold tracking-wide text-accent-dark uppercase">{t.fleets.eyebrow}</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">{t.fleets.title}</h2>
          <p className="mt-3 max-w-2xl text-muted">{t.fleets.lead}</p>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            <div className={`card ${s.reveal} ${s.tilt} p-6 lg:col-span-2`}>
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{t.fleets.pending}</h3>
                <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent-dark">{t.fleets.jobs}</span>
              </div>
              {t.fleets.rows.map((r) => (
                <div key={r.p} className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-panel-line p-4">
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <div className="text-sm font-semibold">{r.t} · <span className="font-mono">{r.p}</span></div>
                    <div className="mt-0.5 text-xs text-muted">{r.k}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold tracking-tight">{r.v}</div>
                    <div className="text-[11px] text-muted">{t.fleets.vat}</div>
                  </div>
                  <span className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">{t.fleets.approve}</span>
                </div>
              ))}
            </div>
            <div className={`card ${s.reveal} ${s.tilt} p-6`}>
              <h3 className="font-bold">{t.fleets.spend}</h3>
              <div className="mt-1 text-3xl font-extrabold tracking-tight">{lang === "en" ? "₺26,550" : "₺26.550"}</div>
              <div className="text-xs text-muted">{t.fleets.spendSub}</div>
              <div className="mt-5 space-y-3">
                {t.fleets.cats.map((l, i) => (
                  <div key={l}>
                    <div className="text-xs font-medium">{l}</div>
                    <div className="mt-1 h-2 rounded-full bg-panel">
                      <div className={`${s.spendBar} h-2 rounded-full ${i === 0 ? "bg-accent" : "bg-ink"}`} style={{ width: `${[100, 90, 65, 43][i]}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className={`card ${s.reveal} ${s.tilt} p-6`}>
              <h3 className="font-bold">{t.fleets.mapTitle}</h3>
              <p className="mt-1 text-sm text-muted">{t.fleets.mapBody}</p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-signal/12 px-2.5 py-1 text-signal-dark">{t.fleets.chips[0]}</span>
                <span className="rounded-full bg-accent/10 px-2.5 py-1 text-accent-dark">{t.fleets.chips[1]}</span>
                <span className="rounded-full bg-panel px-2.5 py-1 text-muted">{t.fleets.chips[2]}</span>
              </div>
            </div>
            <div className={`card ${s.reveal} ${s.tilt} p-6`}>
              <h3 className="font-bold">{t.fleets.logTitle}</h3>
              <p className="mt-1 text-sm text-muted">{t.fleets.logBody}</p>
            </div>
            <div className={`card ${s.reveal} ${s.tilt} p-6`}>
              <h3 className="font-bold">{t.fleets.invTitle}</h3>
              <p className="mt-1 text-sm text-muted">{t.fleets.invBody}</p>
            </div>
          </div>
        </section>

        {/* For ustas */}
        <section id="ustalar" className="scroll-mt-8 border-y border-panel-line bg-panel">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-16 sm:px-6 md:grid-cols-[1.4fr_1fr]">
            <div className={s.reveal}>
              <p className="text-sm font-bold tracking-wide text-signal-dark uppercase">{t.ustas.eyebrow}</p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{t.ustas.title}</h2>
              <p className="mt-3 max-w-xl text-muted">{t.ustas.body}</p>
            </div>
            <a href={waUsta} className={`${s.reveal} inline-flex items-center justify-center gap-2 justify-self-start rounded-lg bg-signal px-6 py-3.5 font-semibold text-white transition hover:bg-signal-dark md:justify-self-end`}>
              <WhatsAppIcon /> {t.ustas.cta}
            </a>
          </div>
        </section>

        {/* Service area + the 3D corridor */}
        <section className={`${s.hero} text-white`}>
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-20 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="relative z-10">
              <h2 className={`${s.reveal} text-3xl font-extrabold tracking-tight sm:text-4xl`}>{t.area.title}</h2>
              <p className={`${s.reveal} mt-3 max-w-md text-white/70`}>{t.area.body}</p>
              <ol className={`${s.reveal} mt-8 flex flex-wrap items-center gap-2`}>
                {CORRIDOR.map((c, i) => (
                  <li key={c} className="flex items-center gap-2">
                    <span className="rounded-lg bg-white/10 px-3.5 py-2 font-bold ring-1 ring-white/15">{c}</span>
                    {i < CORRIDOR.length - 1 && <span className="h-0.5 w-6 bg-[repeating-linear-gradient(90deg,#d6531c_0_6px,transparent_6px_10px)]" aria-hidden />}
                  </li>
                ))}
              </ol>
            </div>
            <Hero3D t={t.scene} cards={false} />
          </div>
        </section>

        {/* FAQ */}
        <section id="sss" className="scroll-mt-8 border-t border-panel-line">
          <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t.faq.title}</h2>
            <div className="mt-8 divide-y divide-panel-line rounded-2xl border border-panel-line bg-white">
              {t.faq.items.map((f) => (
                <details key={f.q} className="group px-6 py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                    {f.q}
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-panel transition group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA + contact */}
        <section id="iletisim" className="scroll-mt-8 bg-accent">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-3xl font-extrabold text-white">{t.cta.title}</h2>
              <p className="mt-1 text-white/90">
                {t.cta.body} {CONTACT.EMAIL}
                {CONTACT.PHONE_E164 && <> · {CONTACT.PHONE_DISPLAY}</>}
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              {panelHref ? (
                <Link href={panelHref} className="inline-flex justify-center rounded-lg bg-ink px-6 py-3 font-semibold text-white transition hover:bg-black">{t.nav.panel}</Link>
              ) : (
                <Link href="/signup" className="inline-flex justify-center rounded-lg bg-ink px-6 py-3 font-semibold text-white transition hover:bg-black">{t.hero.cta}</Link>
              )}
              <a href={`mailto:${CONTACT.EMAIL}`} className="inline-flex justify-center rounded-lg border border-white/70 px-6 py-3 font-semibold text-white transition hover:bg-white/10">{t.cta.email}</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-ink text-white/60">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Logo size={44} dark tagline={t.tagline} />
            <p className="mt-4 max-w-xs">{t.footer.about}</p>
          </div>
          <div>
            <p className="font-semibold text-white">{t.footer.legal}</p>
            <ul className="mt-3 space-y-2">
              <li><Link href="/kvkk" className="hover:text-white">{t.footer.kvkk}</Link></li>
              <li><Link href="/kvkk#cerez" className="hover:text-white">{t.footer.cookies}</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-white">{t.footer.contact}</p>
            <ul className="mt-3 space-y-2">
              <li><a href={`mailto:${CONTACT.EMAIL}`} className="hover:text-white">{CONTACT.EMAIL}</a></li>
              <li>{CONTACT.ADDRESS}</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-5 text-xs sm:px-6">
            © {new Date().getFullYear()} {CONTACT.LEGAL_NAME} · MERSİS {CONTACT.MERSIS} · {CONTACT.TAX}
          </p>
        </div>
      </footer>

      <a
        href={wa}
        className={`${s.waFab} fixed right-5 bottom-5 z-30 grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-lg shadow-black/25 transition hover:scale-105`}
        aria-label={t.hero.whatsapp}
      >
        <WhatsAppIcon className="size-7" />
      </a>
    </div>
  );
}
