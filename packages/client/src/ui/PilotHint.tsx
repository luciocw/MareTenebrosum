import type { CampaignId } from "@mare/engine";
import { useState } from "react";
import { PILOT_KEYS } from "../i18n/cast.ts";
import { pilotPortrait } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import type { HintId } from "../state/tutorial.ts";

interface PilotHintProps {
  readonly hint: HintId;
  readonly campaign: CampaignId;
  readonly onDismiss: () => void;
}

/**
 * Bilhete do piloto: uma dica curta de cada vez, no momento em que ela faz sentido.
 * Pode ser recolhido num ícone para não cobrir o mapa, e reaberto com um toque.
 */
export const PilotHint = ({ hint, campaign, onDismiss }: PilotHintProps) => {
  const t = useTranslate();
  const [folded, setFolded] = useState(false);
  if (folded) {
    return (
      <button type="button" className="pilot-badge" aria-label={t("hint.reopen")} onClick={() => setFolded(false)}>
        <img className="pixel-icon" src={pilotPortrait()} width={32} height={32} alt="" />
      </button>
    );
  }
  return (
    <aside className="pilot" role="note" aria-label={t("hint.pilot")}>
      <img className="pixel-icon pilot__portrait" src={pilotPortrait()} width={40} height={40} alt="" />
      <div className="pilot__text">
        <span className="pilot__name">{t(PILOT_KEYS[campaign])}</span>
        <p>{t(`hint.${hint}`)}</p>
      </div>
      <div className="pilot__actions">
        <button type="button" className="ink-button ink-button--small" onClick={() => setFolded(true)}>
          {t("hint.fold")}
        </button>
        <button type="button" className="ink-button pilot__ok" onClick={onDismiss}>
          {t("hint.ok")}
        </button>
      </div>
    </aside>
  );
};
