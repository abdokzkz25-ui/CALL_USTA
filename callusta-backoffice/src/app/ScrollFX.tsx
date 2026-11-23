"use client";

import { useEffect } from "react";

// Landing page scroll effects, nothing more:
//  - elements with `revealClass` fade/slide in once as they enter the screen;
//  - <html> gets data-scrolled once you leave the top (solid header).
// Under prefers-reduced-motion everything is shown at once.
export function ScrollFX({ revealClass }: { revealClass: string }) {
  useEffect(() => {
    const root = document.documentElement;
    const els = [...document.querySelectorAll<HTMLElement>(`.${revealClass}`)];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    root.dataset.fx = "";
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.shown = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
    );
    els.forEach((el) => (still ? (el.dataset.shown = "") : io.observe(el)));

    const onScroll = () => {
      if (window.scrollY > 40) root.dataset.scrolled = "";
      else delete root.dataset.scrolled;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      delete root.dataset.fx;
      delete root.dataset.scrolled;
    };
  }, [revealClass]);

  return null;
}
