import { LOCALE_NAMES, LOCALES, useLocale, useTranslate } from "../i18n/i18n.tsx";

/** Troca de idioma: vale na hora e fica salva para as próximas partidas. */
export const LanguagePicker = () => {
  const t = useTranslate();
  const { locale, setLocale } = useLocale();
  return (
    <div className="language-picker" role="group" aria-label={t("menu.language")}>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          className={`ink-button language-picker__option${option === locale ? " language-picker__option--chosen" : ""}`}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
        >
          {LOCALE_NAMES[option]}
        </button>
      ))}
    </div>
  );
};
