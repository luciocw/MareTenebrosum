import { createContext, useContext, type ReactNode } from "react";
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

export const TranslateProvider = ({ locale, children }: { locale: Locale; children: ReactNode }) => (
  <TranslateContext.Provider value={createTranslate(locale)}>{children}</TranslateContext.Provider>
);

export const useTranslate = (): Translate => useContext(TranslateContext);

export type { MessageKey };
