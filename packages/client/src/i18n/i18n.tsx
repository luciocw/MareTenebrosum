import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en } from "./en.ts";
import { ptBR, type MessageKey } from "./ptBR.ts";

export type Locale = "pt-BR" | "en";

export type Params = Readonly<Record<string, string | number>>;

export type Translate = (key: MessageKey, params?: Params) => string;

const DICTIONARIES: Readonly<Record<Locale, Readonly<Record<MessageKey, string>>>> = {
  "pt-BR": ptBR,
  en
};

export const detectLocale = (language: string): Locale => (language.toLowerCase().startsWith("pt") ? "pt-BR" : "en");

export const createTranslate =
  (locale: Locale): Translate =>
  (key, params) => {
    const template = DICTIONARIES[locale][key];
    if (params === undefined) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
  };

const TranslateContext = createContext<Translate>(createTranslate("pt-BR"));

export const LOCALES: readonly Locale[] = ["pt-BR", "en"];

/** Nome de cada idioma escrito nele mesmo, como é costume nos seletores. */
export const LOCALE_NAMES: Readonly<Record<Locale, string>> = { "pt-BR": "Português", en: "English" };

const LOCALE_KEY = "mare-tenebrosum:locale";

const isLocale = (value: string | null): value is Locale => LOCALES.some((locale) => locale === value);

/** Idioma salvo pelo jogador; se não houver, o do navegador. */
export const initialLocale = (): Locale => {
  try {
    const saved = window.localStorage.getItem(LOCALE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // Sem armazenamento: segue o navegador.
  }
  return detectLocale(navigator.language);
};

interface LocaleControl {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleControl>({ locale: "pt-BR", setLocale: () => undefined });

export const TranslateProvider = ({ children }: { children: ReactNode }) => {
  const [locale, setLocale] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // Vale só nesta sessão.
    }
  }, [locale]);

  const translate = useMemo(() => createTranslate(locale), [locale]);
  const control = useMemo(() => ({ locale, setLocale }), [locale]);
  return (
    <LocaleContext.Provider value={control}>
      <TranslateContext.Provider value={translate}>{children}</TranslateContext.Provider>
    </LocaleContext.Provider>
  );
};

export const useLocale = (): LocaleControl => useContext(LocaleContext);

export const useTranslate = (): Translate => useContext(TranslateContext);

export type { MessageKey };
