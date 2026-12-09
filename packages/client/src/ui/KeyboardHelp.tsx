import { useTranslate } from "../i18n/i18n.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";

interface KeyboardHelpProps {
  readonly onClose: () => void;
}

/** Teclas de cada ação, para quem joga no computador. */
export const SHORTCUTS: readonly { readonly keys: readonly string[]; readonly label: MessageKey }[] = [
  { keys: ["↑ ↓ ← →", "1–9"], label: "keys.move" },
  { keys: ["Espaço", "Enter"], label: "keys.endTurn" },
  { keys: ["W"], label: "keys.wait" },
  { keys: ["N", "Tab"], label: "keys.next" },
  { keys: ["F"], label: "keys.fortify" },
  { keys: ["R"], label: "keys.road" },
  { keys: ["P"], label: "keys.plow" },
  { keys: ["L"], label: "keys.clear" },
  { keys: ["T"], label: "keys.equip" },
  { keys: ["A"], label: "keys.route" },
  { keys: ["Z"], label: "keys.undo" },
  { keys: ["O"], label: "keys.sailHome" },
  { keys: ["X"], label: "keys.explore" },
  { keys: ["B"], label: "keys.found" },
  { keys: ["V"], label: "keys.openColony" },
  { keys: ["M"], label: "keys.more" },
  { keys: ["E"], label: "keys.europe" },
  { keys: ["C"], label: "keys.council" },
  { keys: ["D"], label: "keys.diplomacy" },
  { keys: ["+", "−"], label: "keys.zoom" },
  { keys: ["?", "H"], label: "keys.help" },
  { keys: ["Esc"], label: "keys.close" }
];

export const KeyboardHelp = ({ onClose }: KeyboardHelpProps) => {
  const t = useTranslate();
  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("keys.title")} onClick={onClose}>
      <article className="letter keyboard-help" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">{t("keys.title")}</h1>
        <dl className="keyboard-help__list">
          {SHORTCUTS.map(({ keys, label }) => (
            <div key={label} className="keyboard-help__row">
              <dt>
                {keys.map((key) => (
                  <kbd key={key}>{key === "Espaço" ? t("keys.space") : key}</kbd>
                ))}
              </dt>
              <dd>{t(label)}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="wax-seal wax-seal--wide" onClick={onClose}>
          {t("menu.close")}
        </button>
      </article>
    </div>
  );
};
