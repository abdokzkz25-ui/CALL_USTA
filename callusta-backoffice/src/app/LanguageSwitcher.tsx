import { LANGS, type Lang } from "./landing-i18n";
import { setLang } from "./lang-action";

/** TR / EN toggle — a plain form posting to a server action (works without
 * JS); the choice is kept in a cookie. `next` = path to return to (default: landing). */
export function LanguageSwitcher({ lang, label, next }: { lang: Lang; label: string; next?: string }) {
  return (
    <form action={setLang} role="group" aria-label={label} className="flex rounded-full bg-panel p-0.5">
      {next && <input type="hidden" name="next" value={next} />}
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="submit"
          name="lang"
          value={l.code}
          aria-pressed={lang === l.code}
          title={l.name}
          className={`min-h-11 min-w-11 rounded-full px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${lang === l.code ? "bg-ink text-white" : "text-ink hover:bg-white"}`}
        >
          {l.label}
        </button>
      ))}
    </form>
  );
}
