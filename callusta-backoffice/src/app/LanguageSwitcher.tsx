import { LANGS, type Lang } from "./landing-i18n";
import { setLang } from "./lang-action";

/** TR / EN toggle for the landing page — a plain form posting to a server
 * action (works without JS); the choice is kept in a cookie. */
export function LanguageSwitcher({ lang, label }: { lang: Lang; label: string }) {
  return (
    <form action={setLang} role="group" aria-label={label} className="flex rounded-lg bg-white/8 p-0.5 ring-1 ring-white/15">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="submit"
          name="lang"
          value={l.code}
          aria-pressed={lang === l.code}
          title={l.name}
          className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition ${lang === l.code ? "bg-white text-ink" : "text-white/70 hover:text-white"}`}
        >
          {l.label}
        </button>
      ))}
    </form>
  );
}
