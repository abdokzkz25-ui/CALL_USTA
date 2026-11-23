"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { DEFAULT_SEGMENT, SEGMENTS, type LandingCopy } from "./landing-i18n";
import s from "./home.module.css";

// The audience picked in the hero tabs, shared with the header button, the
// closing CTA and the mobile sticky CTA. Module-level: one page, one choice.
let current = DEFAULT_SEGMENT;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const setAudience = (i: number) => { current = i; subs.forEach((f) => f()); };
const useAudience = () => useSyncExternalStore(subscribe, () => current, () => DEFAULT_SEGMENT);
const hesap = (i: number) => `/hesap?tur=${SEGMENTS[i]}`;

type Segs = LandingCopy["segments"];

/** Hero audience tabs: swap status, title, body and the primary CTA. Default: Filo. */
export function SegmentSwitcher({ t, label, wa }: { t: Segs; label: string; wa: { href: string; label: string; note: string; icon: ReactNode } }) {
  const sel = useAudience();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const cur = t[sel];

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const next = e.key === "Home" ? 0 : e.key === "End" ? t.length - 1 : step ? (sel + step + t.length) % t.length : null;
    if (next === null) return;
    e.preventDefault();
    setAudience(next);
    tabs.current[next]?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label={label} className={s.tabs} onKeyDown={onKey}>
        {t.map((seg, i) => (
          <button
            key={SEGMENTS[i]}
            ref={(el) => { tabs.current[i] = el; }}
            id={`seg-tab-${SEGMENTS[i]}`}
            type="button"
            role="tab"
            aria-selected={i === sel}
            aria-controls="seg-panel"
            tabIndex={i === sel ? 0 : -1}
            onClick={() => setAudience(i)}
            className={s.tab}
          >
            {seg.label}
          </button>
        ))}
      </div>

      <div id="seg-panel" role="tabpanel" tabIndex={0} aria-labelledby={`seg-tab-${SEGMENTS[sel]}`} className={s.segPanel}>
        <div key={sel} className={s.segIn}>
          <p className={`${s.status} ${cur.live ? s.statusLive : s.statusSoon}`}><span aria-hidden />{cur.status}</p>
          <h2 className={s.segTitle}>{cur.title}</h2>
          <p className={s.segBody}>{cur.body}</p>
        </div>
        <div id="hero-cta" className={s.ctaRow}>
          <Link href={hesap(sel)} className={s.btnAccent}>{cur.cta} <span aria-hidden>→</span></Link>
          <a href={wa.href} className={s.btnOutline}>{wa.icon}{wa.label}</a>
        </div>
        <p className={s.ctaNote}>{wa.note}</p>
      </div>
    </>
  );
}

/** Any link that follows the selected audience (header button). */
export function AudienceLink({ className, children }: { className: string; children: ReactNode }) {
  return <Link href={hesap(useAudience())} className={className}>{children}</Link>;
}

/** Orange closing band: mirrors the hero's audience and says what happens next. */
export function ClosingCta({ t, children }: { t: Segs; children: ReactNode }) {
  const sel = useAudience();
  return (
    <div className={`${s.reveal} ${s.cta}`}>
      <div className="min-w-0 flex-[1_1_420px]">
        <h2 className={`${s.h2} mt-0!`}>{t[sel].closing}</h2>
        <p className={s.ctaBody}>{t[sel].next}</p>
        {children}
      </div>
      <Link href={hesap(sel)} className={s.btnInkLg}>{t[sel].cta} <span aria-hidden>→</span></Link>
    </div>
  );
}

/** Mobile-only bar: shows once the hero CTA has scrolled away, hides near the closing CTA. */
export function StickyCta({ t, label }: { t: Segs; label: string }) {
  const sel = useAudience();
  const [heroGone, setHeroGone] = useState(false);
  const [endNear, setEndNear] = useState(false);

  useEffect(() => {
    const hero = document.getElementById("hero-cta");
    const end = document.getElementById("iletisim");
    if (!hero || !end) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === hero) setHeroGone(!e.isIntersecting && e.boundingClientRect.top < 0);
          else setEndNear(e.isIntersecting || e.boundingClientRect.top < 0);
        }
      },
      { rootMargin: "0px 0px 160px 0px" }
    );
    io.observe(hero);
    io.observe(end);
    return () => io.disconnect();
  }, []);

  const show = heroGone && !endNear;
  return (
    <div className={s.sticky} data-show={show || undefined} aria-label={label} role="region" inert={!show}>
      <Link href={hesap(sel)} className={s.btnAccent}>{t[sel].cta} <span aria-hidden>→</span></Link>
    </div>
  );
}
