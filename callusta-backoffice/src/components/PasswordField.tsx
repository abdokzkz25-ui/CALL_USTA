"use client";

import { useState } from "react";

/** Password input with a show/hide toggle (auth pages). */
export function PasswordField({ autoComplete, minLength, show, hide, id, invalid, describedBy }: { autoComplete: string; minLength?: number; show: string; hide: string; id?: string; invalid?: boolean; describedBy?: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input id={id} name="password" aria-invalid={invalid} aria-describedby={describedBy} type={shown ? "text" : "password"} required minLength={minLength} autoComplete={autoComplete} className="field pr-20" />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-muted transition hover:bg-panel hover:text-ink"
        aria-pressed={shown}
      >
        {shown ? hide : show}
      </button>
    </div>
  );
}
