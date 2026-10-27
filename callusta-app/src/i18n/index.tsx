import { createContext, useCallback, useContext, useMemo, useState, PropsWithChildren } from 'react';
import en from './en';
import tr from './tr';
import ar from './ar';
import ru from './ru';
import fa from './fa';

// Türkiye launch: Turkish (default) + English, plus Arabic, Russian and
// Farsi for foreign drivers on Turkish routes. ar/fa are RTL. The removed
// es/pa/uk files live in git history if a market ever needs them.
export type LanguageCode = 'tr' | 'en' | 'ar' | 'ru' | 'fa';

export type LanguageMeta = { code: LanguageCode; nativeName: string; locale: string; rtl?: boolean };

// Order here is the order shown in the language picker.
export const languages: LanguageMeta[] = [
  { code: 'tr', nativeName: 'Türkçe', locale: 'tr-TR' },
  { code: 'en', nativeName: 'English', locale: 'en-GB' },
  { code: 'ar', nativeName: 'العربية', locale: 'ar', rtl: true },
  { code: 'ru', nativeName: 'Русский', locale: 'ru-RU' },
  { code: 'fa', nativeName: 'فارسی', locale: 'fa-IR', rtl: true },
];

// Every dictionary is typed against `en`'s exact shape, so a missing translation key
// is a compile error, not a silent English fallback discovered live
// during a pitch.
const dictionaries: Record<LanguageCode, typeof en> = { tr, en, ar, ru, fa };

type Vars = Record<string, string | number>;

function get(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

function interpolate(value: unknown, vars?: Vars): string {
  if (typeof value !== 'string') return String(value ?? '');
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

type I18nContextValue = {
  lang: LanguageCode;
  setLang: (l: LanguageCode) => void;
  /** Translate a dot-path key, e.g. t('home.sosLabel'), with optional {var} interpolation. */
  t: (key: string, vars?: Vars) => string;
  /** For keys whose value is a string array (status-step lists), e.g. tList('tracking.steps'). */
  tList: (key: string) => string[];
  isRTL: boolean;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: PropsWithChildren<{}>) {
  const [lang, setLang] = useState<LanguageCode>('tr');

  const t = useCallback(
    (key: string, vars?: Vars) => {
      const dict = dictionaries[lang];
      const value = get(dict, key) ?? get(dictionaries.en, key) ?? key;
      return interpolate(value, vars);
    },
    [lang]
  );

  const tList = useCallback(
    (key: string) => {
      const dict = dictionaries[lang];
      const value = get(dict, key) ?? get(dictionaries.en, key);
      return Array.isArray(value) ? (value as string[]) : [];
    },
    [lang]
  );

  const isRTL = languages.find((l) => l.code === lang)?.rtl ?? false;

  const value = useMemo(() => ({ lang, setLang, t, tList, isRTL }), [lang, t, tList, isRTL]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within an I18nProvider');
  return ctx;
}

/** BCP-47 locale for dates/numbers in the given language. */
export const localeFor = (lang: LanguageCode) => languages.find((l) => l.code === lang)!.locale;
