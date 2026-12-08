import { pilotPortrait } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import type { HintId } from "../state/tutorial.ts";

interface PilotHintProps {
  readonly hint: HintId;
  readonly onDismiss: () => void;
}

/** Bilhete do piloto: uma dica curta de cada vez, no momento em que ela faz sentido. */
export const PilotHint = ({ hint, onDismiss }: PilotHintProps) => {
  const t = useTranslate();
  return (
    <aside className="pilot" role="note" aria-label={t("hint.pilot")}>
      <img className="pixel-icon pilot__portrait" src={pilotPortrait()} width={40} height={40} alt="" />
      <div className="pilot__text">
        <span className="pilot__name">{t("hint.pilot")}</span>
        <p>{t(`hint.${hint}`)}</p>
      </div>
      <button type="button" className="ink-button pilot__ok" onClick={onDismiss}>
        {t("hint.ok")}
      </button>
    </aside>
  );
};
