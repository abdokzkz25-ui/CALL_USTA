import type { Metadata } from "next";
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
import { AudienceLink, ClosingCta, SegmentSwitcher, StickyCta } from "./SegmentSwitcher";
import s from "./home.module.css";

// Public landing page (proxy.ts lets "/" through without a session).
// Copy + honesty rules: ./landing-i18n.ts. Styles: ./home.module.css.

export const metadata: Metadata = { title: "Usta Çağır — Yolda kalan herkese, en yakın usta" };

/** CONTACT still holds "[...]" placeholders until the founder fills it in; never print those. */
const known = (v: string) => !!v && !v.includes("[");

const ICON_PATHS: Record<string, string[]> = {
  wrench: ["M14.5 5.5a4.5 4.5 0 00-5.7 5.7L3 17l4 4 5.8-5.8a4.5 4.5 0 005.7-5.7l-2.8 2.8-2.4-.5-.5-2.4z"],
  tow: ["M2 16V9h9v7", "M11 11h4l3 3v2h-7", "M14 6l7-3", "M21 3v6", "M5 19a2 2 0 100-4 2 2 0 000 4zM16 19a2 2 0 100-4 2 2 0 000 4z"],
  tire: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z", "M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"],
  bolt: ["M13 2L4 14h7l-1 8 9-12h-7z"],
};
const SERVICE_ICONS = ["wrench", "tow", "tire", "bolt"];
function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
function MailIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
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

export default async function LandingPage({ searchParams }: PageProps<"/">) {
  const q = (await searchParams).lang;
  const saved = (await cookies()).get("uc_lang")?.value;
  const lang: Lang = isLang(q) ? q : isLang(saved) ? saved : "tr";
  const t = DICT[lang];

  const profile = await getProfile();
  const panelHref = profile ? roleHome(profile.role) : null;
  const waReal = whatsappHref(t.wa.text); // null until CONTACT.PHONE_E164 is set
  const tel = phoneHref();

  // Contact action: WhatsApp once CONTACT has a number, an honest email link until then.
  const ask = waReal
    ? { href: waReal, label: t.hero.whatsapp, icon: <WhatsAppIcon /> }
    : { href: `mailto:${CONTACT.EMAIL}`, label: t.hero.email, icon: <MailIcon /> };

  const navLinks = [
    { href: "#hizmetler", label: t.nav.services },
    { href: "#nasil", label: t.nav.how },
    { href: "#panel", label: t.nav.panel },
    { href: "#bolge", label: t.nav.area },
    { href: "#usta", label: t.nav.usta },
    { href: "#sss", label: t.nav.faq },
  ];
  const account = panelHref ? { href: panelHref, label: t.nav.toPanel } : { href: "/login", label: t.nav.login };

  return (
    <div lang={lang} className={s.page}>
      <ScrollFX key={lang} revealClass={s.reveal} />

      <header className={s.header}>
        <nav className={s.nav} aria-label={t.nav.label}>
          <Logo size={36} />
          <ul className={s.navLinks}>
            {navLinks.map((l) => (
              <li key={l.href}><a href={l.href} className={s.navLink}>{l.label}</a></li>
            ))}
            <li className={s.navMobileOnly}><Link href={account.href} className={s.navLink}>{account.label}</Link></li>
          </ul>
          <div className={s.navEnd}>
            <LanguageSwitcher lang={lang} label={t.language} />
            <Link href={account.href} className={`${s.navLink} ${s.navDesktopOnly} font-semibold`}>{account.label}</Link>
            <AudienceLink className={s.btnInkSm}>{t.nav.signup}</AudienceLink>
          </div>
        </nav>
      </header>

      <main id="top">
        {/* 1. Hero: copy + audience tabs, usta photo with two static example cards */}
        <section className={`${s.wrap} ${s.hero}`}>
          <div className={s.heroCopy}>
            <p className={s.badge}><span aria-hidden />{t.hero.pilot}</p>
            <h1 className={s.h1}>{t.hero.h1} <span className="block text-accent-dark">{t.hero.h1accent}</span></h1>
            <SegmentSwitcher
              t={t.segments}
              label={t.hero.segLabel}
              wa={{ href: ask.href, label: ask.label, note: t.hero.whatsappNote, icon: ask.icon }}
            />
          </div>

          <div className={s.heroMedia}>
            <div className={s.heroPhoto}>
              <Image
                src="/images/usta-workshop-hero.webp"
                alt={t.hero.photoAlt}
                fill
                priority
                sizes="(min-width: 1200px) 520px, (min-width: 900px) 45vw, 100vw"
                className="object-cover object-[65%_30%]"
              />
            </div>
            <div className={`${s.demo} ${s.demoQuote}`}>
              <p className={s.demoTag}>{t.hero.quoteLabel}</p>
              <p className={s.demoSmall}>{t.hero.quoteTitle}</p>
              <p className={s.demoBig}>{t.hero.quoteRange}</p>
              <p className={s.demoSmall}>{t.hero.quoteVat}</p>
              <p className={s.demoWait}><span aria-hidden />{t.hero.quoteStatus}</p>
            </div>
            <div className={`${s.demo} ${s.demoStatus}`}>
              <p className={s.demoTag}>{t.hero.statusLabel}</p>
              <p className={s.demoGo}><span aria-hidden />{t.hero.statusText}</p>
            </div>
          </div>
        </section>

        {/* Factual trust strip */}
        <section className={s.rules}>
          <ul className={s.wrap}>
            {t.rules.map((r) => <li key={r}><span aria-hidden>✓</span>{r}</li>)}
          </ul>
        </section>

        {/* 2. Services */}
        <section id="hizmetler" className={`${s.wrap} ${s.section}`}>
          <p className={s.eyebrow}>{t.services.eyebrow}</p>
          <h2 className={s.h2}>{t.services.title}</h2>
          <ul className={s.services}>
            {t.services.items.map((sv, i) => (
              <li key={sv.t} className={s.reveal}>
                <span className={s.svcIcon}><Icon name={SERVICE_ICONS[i]} /></span>
                <h3>{sv.t}</h3>
                <p>{sv.b}</p>
              </li>
            ))}
          </ul>
          <p className={s.note}>{t.services.note}</p>
        </section>

        {/* 3. Three steps */}
        <section id="nasil" className={s.dark}>
          <div className={`${s.wrap} ${s.section}`}>
            <p className={`${s.eyebrow} text-[#ff9a5c]!`}>{t.how.eyebrow}</p>
            <h2 className={`${s.h2} max-w-[820px]`}>{t.how.title}</h2>
            <ol className={s.steps}>
              {t.how.steps.map((st, i) => (
                <li key={st.title} className={s.reveal}>
                  <p className={s.stepNum}>{String(i + 1).padStart(2, "0")}</p>
                  <h3>{st.title}</h3>
                  <p>{st.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4. Fleet panel: real screenshot + product roadmap */}
        <section id="panel" className={`${s.wrap} ${s.section}`}>
          <p className={s.eyebrow}>{t.panel.eyebrow}</p>
          <h2 className={s.h2}>{t.panel.title}</h2>
          <p className={s.lead}>{t.panel.lead}</p>
          <div className={s.panelGrid}>
            <figure className={`${s.reveal} ${s.browser}`}>
              <figcaption className={s.browserBar}>
                <span aria-hidden className={s.dots}><i /><i /><i /></span>
                {t.panel.shotLabel}
              </figcaption>
              <div className={s.shot}>
                <Image src="/images/panel-fleet.webp" alt={t.panel.shotAlt} fill sizes="(min-width: 1200px) 720px, (min-width: 960px) 60vw, 100vw" className="object-cover object-top" />
              </div>
            </figure>
            <ul className={`${s.reveal} ${s.points}`}>
              {t.panel.points.map((p) => <li key={p}><span aria-hidden>✓</span>{p}</li>)}
            </ul>
          </div>
          <div className={s.roadmap}>
            <p>{t.panel.roadmapTitle}</p>
            <ul>
              {t.panel.products.map((p) => (
                <li key={p.name} className={s[p.state]}>
                  {p.name} <span>{t.panel[p.state]}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5. Pilot service area + calm 3D corridor */}
        <section id="bolge" className={s.pale}>
          <div className={`${s.wrap} ${s.section} ${s.area}`}>
            <div className={s.areaCopy}>
              <p className={s.eyebrow}>{t.area.eyebrow}</p>
              <h2 className={s.h2}>{t.area.title}</h2>
              <p className={s.lead}>{t.area.body}</p>
              <ol className={s.corridor}>
                {CORRIDOR.map((c) => <li key={c}>{c}</li>)}
              </ol>
              <p className={s.disclaimer}>{t.area.disclaimer}</p>
              <a href={ask.href} className={s.btnGreen}>{ask.icon}{t.area.cta}</a>
            </div>
            <Hero3D />
          </div>
        </section>

        {/* 6. Usta and tow-firm recruitment */}
        <section id="usta" className={`${s.wrap} ${s.section} ${s.usta}`}>
          <div className={`${s.reveal} ${s.ustaPhoto}`}>
            <Image
              src="/images/sanayi-provider-team.webp"
              alt={t.usta.alt}
              fill
              sizes="(min-width: 1200px) 560px, (min-width: 900px) 45vw, 100vw"
              className="object-cover object-center"
            />
          </div>
          <div className={s.ustaCopy}>
            <p className={`${s.eyebrow} text-signal-dark!`}>{t.usta.eyebrow}</p>
            <h2 className={s.h2}>{t.usta.title}</h2>
            <p className={s.lead}>{t.usta.body}</p>
            <ol className={s.ustaSteps}>
              {t.usta.steps.map((st, i) => (
                <li key={st.t}><span aria-hidden>{i + 1}</span><div><strong>{st.t}</strong><p>{st.b}</p></div></li>
              ))}
            </ol>
            <p className={s.perk}><span aria-hidden>✓</span>{t.usta.perk}</p>
            <Link href="/hesap?tur=usta" className={s.btnGreen}>{t.usta.cta} <span aria-hidden>→</span></Link>
          </div>
        </section>

        {/* 7. FAQ */}
        <section id="sss" className={`${s.wrap} ${s.section} ${s.faq}`}>
          <h2 className={s.h2}>{t.faq.title}</h2>
          <div className={s.faqList}>
            {t.faq.items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}<span aria-hidden>+</span></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 8. Closing CTA: mirrors the hero audience */}
        <section id="iletisim" className={`${s.wrap} ${s.closing}`}>
          <ClosingCta t={t.segments}>
            <p className={s.ctaContact}>
              {t.closing.contact} <a href={`mailto:${CONTACT.EMAIL}`}>{CONTACT.EMAIL}</a>
              {tel && <> · <a href={tel}>{CONTACT.PHONE_DISPLAY}</a></>}
              {waReal && <> · <a href={waReal}>{t.footer.whatsapp}</a></>}
            </p>
          </ClosingCta>
        </section>
      </main>

      {/* 9. Footer */}
      <footer className={s.footer}>
        <div className={`${s.wrap} ${s.footerGrid}`}>
          <div>
            <Logo size={40} dark tagline={t.tagline} />
            <p className={s.footerAbout}>{t.footer.about}</p>
            <div className="w-fit"><LanguageSwitcher lang={lang} label={t.language} /></div>
          </div>
          <nav aria-label={t.footer.label}>
            <p className={s.footerHead}>{t.footer.legal}</p>
            <ul>
              <li><Link href="/kvkk">{t.footer.kvkk}</Link></li>
              <li><Link href="/kvkk#cerez">{t.footer.cookies}</Link></li>
            </ul>
          </nav>
          <div>
            <p className={s.footerHead}>{t.footer.contact}</p>
            <ul>
              <li><a href={`mailto:${CONTACT.EMAIL}`}>{CONTACT.EMAIL}</a></li>
              {tel && <li><a href={tel}>{CONTACT.PHONE_DISPLAY}</a></li>}
              {waReal && <li><a href={waReal}>{t.footer.whatsapp}</a></li>}
              {known(CONTACT.ADDRESS) && <li>{CONTACT.ADDRESS}</li>}
            </ul>
          </div>
        </div>
        <p className={`${s.wrap} ${s.footerLegal}`}>
          © {new Date().getFullYear()} {known(CONTACT.LEGAL_NAME) ? CONTACT.LEGAL_NAME : "Usta Çağır"}
          {known(CONTACT.MERSIS) && <> · MERSİS {CONTACT.MERSIS}</>}
          {known(CONTACT.TAX) && <> · {CONTACT.TAX}</>}
        </p>
      </footer>

      <StickyCta t={t.segments} label={t.sticky.label} />
      {waReal && (
        <a href={waReal} className={s.waFab} aria-label={t.wa.label}>
          <WhatsAppIcon className="size-7" />
        </a>
      )}
    </div>
  );
}
