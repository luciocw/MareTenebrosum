import type { NationId, TaxDemand } from "@mare/engine";
import type { Dispatch } from "react";
import { RULER_KEYS } from "../i18n/cast.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { GOOD_NAME_KEYS } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";

interface KingLetterProps {
  readonly demand: TaxDemand;
  readonly currentRate: number;
  readonly nation: NationId;
  readonly dispatch: Dispatch<UiAction>;
}

/** Carta do Rei com o pedido de imposto: aceitar ou boicotar. */
export const KingLetter = ({ demand, currentRate, nation, dispatch }: KingLetterProps) => {
  const t = useTranslate();
  const good = t(GOOD_NAME_KEYS[demand.good]).toLowerCase();
  // O botão usa o nome com maiúscula, como rótulo.
  const goodLabel = t(GOOD_NAME_KEYS[demand.good]);
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t("king.title")}>
      <article className="letter">
        <h1 className="letter__title">{t("king.title")}</h1>
        <p className="letter__body">{t("king.body", { from: currentRate, to: demand.rate })}</p>
        <p className="letter__signature">— {t(RULER_KEYS[nation])}</p>
        <p className="letter__note">{t("king.refuseNote", { good })}</p>
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "answerTax", accept: false })}>
            {t("king.refuse", { good: goodLabel })}
          </button>
          <button type="button" className="wax-seal wax-seal--wide" onClick={() => dispatch({ type: "answerTax", accept: true })}>
            {t("king.accept")}
          </button>
        </div>
      </article>
    </div>
  );
};
