"use client";

import { useEffect } from "react";

// Scroll motion for the landing page, in every browser (iOS Safari included,
// which lacks CSS scroll timelines):
//  - elements with `revealClass` fade/slide in as they enter the screen;
//  - <html> gets data-scrolled once you leave the top (solid header) and
//    --sp (0–1 page progress) / --sy (px scrolled) for the progress bar and
//    hero parallax in landing.module.css.
// Under prefers-reduced-motion everything is shown at once, no parallax.
export function ScrollFX({ revealClass }: { revealClass: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const els = [...document.querySelectorAll<HTMLElement>(`.${revealClass}`)];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    root.dataset.fx = "";
    if (still) els.forEach((el) => (el.dataset.shown = ""));

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.shown = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 }
    );
    if (!still) els.forEach((el) => io.observe(el));

    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const max = root.scrollHeight - window.innerHeight;
      root.style.setProperty("--sp", (max > 0 ? y / max : 0).toFixed(4));
      if (!still) root.style.setProperty("--sy", String(Math.min(y, 1200)));
      if (y > 40) root.dataset.scrolled = "";
      else delete root.dataset.scrolled;
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
      delete root.dataset.fx;
      delete root.dataset.scrolled;
      root.style.removeProperty("--sp");
      root.style.removeProperty("--sy");
    };
  }, [revealClass]);

  return null;
}
