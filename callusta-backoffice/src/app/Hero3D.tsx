"use client";

import { useRef } from "react";
import s from "./landing.module.css";
import type { LandingCopy } from "./landing-i18n";

// The hero's 3D "corridor": a tilted map of the pilot strip (Tuzla → İzmit)
// with the TEM and D-100, a truck calling for help near Dilovası and a green
// usta van driving to it. The pointer nudges the tilt; scrolling flattens it
// (landing.module.css). Purely decorative — the copy beside it says it all.
const CITIES = [
  { name: "Tuzla", x: 62, y: 250 },
  { name: "Gebze", x: 210, y: 214 },
  { name: "Dilovası", x: 330, y: 214 },
  { name: "İzmit", x: 548, y: 236 },
];
const BOXES = [
  { x: 150, y: 170, w: 46, d: 30, h: 26 },
  { x: 236, y: 160, w: 34, d: 34, h: 40 },
  { x: 404, y: 196, w: 54, d: 26, h: 20 },
  { x: 470, y: 120, w: 30, d: 30, h: 34 },
  { x: 92, y: 140, w: 36, d: 24, h: 18 },
];

export function Hero3D({ t, cards = true }: { t: LandingCopy["scene"]; cards?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    el.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };
  const reset = () => {
    ref.current?.style.setProperty("--mx", "0");
    ref.current?.style.setProperty("--my", "0");
  };

  return (
    <div className={s.sceneWrap} onPointerMove={onMove} onPointerLeave={reset} aria-hidden>
      <div className={s.scene} ref={ref}>
        <div className={s.plane}>
          <svg className={s.map} viewBox="0 0 600 440" width="600" height="440">
            <defs>
              <pattern id="grid" width="30" height="30" patternUnits="userSpaceOnUse">
                <path d="M30 0H0V30" fill="none" stroke="rgb(255 255 255 / .05)" />
              </pattern>
            </defs>
            <rect width="600" height="440" rx="22" fill="#2b261f" />
            <rect width="600" height="440" rx="22" fill="url(#grid)" />
            {/* Marmara / İzmit Körfezi */}
            <path d="M0 300 C90 290 160 300 240 286 S360 270 420 292 S540 300 600 284 V440 H0Z" fill="#1c3540" />
            <path d="M0 300 C90 290 160 300 240 286 S360 270 420 292 S540 300 600 284" fill="none" stroke="#2f5566" strokeWidth="2" />
            {/* TEM (O-4) */}
            <path d="M0 132 C150 150 260 160 360 170 S520 176 600 158" fill="none" stroke="#4a4235" strokeWidth="11" strokeLinecap="round" />
            <path className={s.flow} d="M0 132 C150 150 260 160 360 170 S520 176 600 158" fill="none" stroke="rgb(250 248 243 / .35)" strokeWidth="1.5" />
            {/* D-100 */}
            <path d="M0 256 C120 250 170 236 215 236 S300 236 352 244 S470 262 600 246" fill="none" stroke="#4a4235" strokeWidth="11" strokeLinecap="round" />
            <path className={s.flow} d="M0 256 C120 250 170 236 215 236 S300 236 352 244 S470 262 600 246" fill="none" stroke="rgb(250 248 243 / .35)" strokeWidth="1.5" />
            {/* Connector Gebze–TEM */}
            <path d="M212 236 C216 200 222 180 230 160" fill="none" stroke="#4a4235" strokeWidth="7" strokeLinecap="round" />
            {/* Route the van takes */}
            <path className={s.route} d="M215 236 C 250 232, 290 234, 326 240" fill="none" stroke="#1f9d63" strokeWidth="4" strokeLinecap="round" />
            <text x="22" y="122" fill="rgb(255 255 255 / .35)" fontSize="11" fontWeight="700" fontFamily="var(--font-sans)">TEM · O-4</text>
            <text x="22" y="276" fill="rgb(255 255 255 / .35)" fontSize="11" fontWeight="700" fontFamily="var(--font-sans)">D-100</text>
            {CITIES.map((c) => (
              <circle key={c.name} cx={c.x} cy={c.y + 22} r="4" fill="#faf8f3" opacity=".8" />
            ))}
          </svg>

          {BOXES.map((b, i) => (
            <div key={i} className={s.box} style={{ left: b.x, top: b.y, "--w": `${b.w}px`, "--d": `${b.d}px`, "--h": `${b.h}px` } as React.CSSProperties}>
              <i className={s.top} />
              <i className={s.front} />
              <i className={s.side} />
            </div>
          ))}

          {CITIES.map((c) => (
            <div key={c.name} className={s.anchor} style={{ left: c.x, top: c.y + 22 }}>
              <span className={`${s.billboard} ${s.city}`}>{c.name}</span>
            </div>
          ))}

          {/* Broken-down truck near Dilovası */}
          <div className={s.anchor} style={{ left: 356, top: 246 }}>
            <span className={s.pulse} />
            <span className={`${s.pulse} ${s.b}`} />
            <div className={s.billboard}>
              <div className={`${s.pin} ${s.pinAlert}`}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3L2 21h20z" /><path d="M12 10v4M12 17.5h.01" /></svg>
              </div>
              <div className={s.stem} />
            </div>
          </div>

          {/* Usta van on its way */}
          <div className={s.van}>
            <div className={s.anchor}>
              <div className={s.billboard}>
                <div className={`${s.pin} ${s.pinVan}`}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 5.5a4.5 4.5 0 00-5.7 5.7L3 17l4 4 5.8-5.8a4.5 4.5 0 005.7-5.7l-2.8 2.8-2.4-.5-.5-2.4z" /></svg>
                </div>
                <div className={s.stem} />
              </div>
            </div>
          </div>
        </div>

        {/* Floating cards */}
        {cards && (<>
        <div className={`${s.float} w-60 p-4`} style={{ right: -24, top: -6 }}>
          <div className="flex items-center gap-2 text-xs font-semibold text-signal-dark">
            <span className={s.live} /> {t.onTheWay}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-bold">Mehmet Usta</span>
            <span className="text-2xl font-extrabold tracking-tight">12 {t.min}</span>
          </div>
          <div className="mt-0.5 font-mono text-xs text-muted">34 ABC 107 · D-100, Dilovası</div>
          <div className={`${s.bar} mt-3`}><i /></div>
        </div>
        <div className={`${s.float} ${s.b} w-64 p-4`} style={{ left: 40, bottom: -6 }}>
          <div className="text-xs font-semibold text-muted">{t.rangeTitle}</div>
          <div className="mt-1 text-xl font-extrabold tracking-tight">₺5.000 – ₺8.500</div>
          <div className="text-xs text-muted">{t.rangeSub}</div>
          <div className="mt-3 flex gap-2">
            <span className="flex-1 rounded-lg bg-accent py-1.5 text-center text-sm font-semibold text-white">{t.approve}</span>
            <span className="flex-1 rounded-lg border border-line py-1.5 text-center text-sm font-semibold">{t.decline}</span>
          </div>
        </div>
        </>)}
      </div>
    </div>
  );
}
