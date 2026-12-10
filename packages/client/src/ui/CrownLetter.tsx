import { CROWN_FAIL_TAX, CROWN_REFUSE_TAX, CROWN_TURNS, crownProgress, type CrownRequest, type GameState, type NationId, type Player } from "@mare/engine";
import type { Dispatch } from "react";
import { RULER_KEYS } from "../i18n/cast.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { GOOD_NAME_KEYS } from "../i18n/names.ts";
import type { MessageKey } from "../i18n/ptBR.ts";
import type { UiAction } from "../state/uiReducer.ts";

const ASK_KEYS: Readonly<Record<CrownRequest["kind"], MessageKey>> = {
  ship: "crown.ask.ship",
  found: "crown.ask.found",
  grow: "crown.ask.grow",
  explore: "crown.ask.explore"
};

/** O texto do pedido, com o bem traduzido. */
const useAsk = (request: CrownRequest, turns: number): string => {
  const t = useTranslate();
  const good = request.good === null ? "" : t(GOOD_NAME_KEYS[request.good]).toLowerCase();
  return t(ASK_KEYS[request.kind], { target: request.target, good, turns });
};

/** Carta do Rei com um pedido novo: aceitar ou recusar. */
export const CrownLetter = ({ request, nation, dispatch }: { readonly request: CrownRequest; readonly nation: NationId; readonly dispatch: Dispatch<UiAction> }) => {
  const t = useTranslate();
  const ask = useAsk(request, CROWN_TURNS);
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t("crown.title")}>
      <article className="letter event-letter">
        <p className="event-letter__label">{t("crown.label")}</p>
        <h1 className="letter__title">{t("crown.title")}</h1>
        <p className="letter__body">{ask}</p>
        <p className="letter__body">
          {request.rewardGold > 0 ? t("crown.rewardGold", { gold: request.rewardGold }) : t("crown.rewardTax", { tax: request.rewardTax })}
        </p>
        <p className="letter__signature">— {t(RULER_KEYS[nation])}</p>
        <p className="letter__note">{t("crown.terms", { fail: CROWN_FAIL_TAX, refuse: CROWN_REFUSE_TAX })}</p>
        <div className="event-letter__choices">
          <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "answerCrown", accept: true })}>
            {t("crown.accept")}
          </button>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "answerCrown", accept: false })}>
            {t("crown.refuse")}
          </button>
        </div>
      </article>
    </div>
  );
};

/** Lembrete do pedido aceito: quanto falta e quantos turnos restam. */
export const CrownBanner = ({ game, player }: { readonly game: GameState; readonly player: Player }) => {
  const t = useTranslate();
  const request = player.crownRequest;
  const left = request === null ? 0 : Math.max(0, request.due - game.turn);
  const ask = useAsk(request ?? { kind: "found", good: null, target: 1, baseline: 0, progress: 0, due: 0, rewardGold: 0, rewardTax: 0, accepted: true }, left);
  if (request === null || !request.accepted) return null;
  const done = Math.min(request.target, crownProgress(game, player));
  return (
    <details className="crown-banner">
      <summary>{t("crown.banner", { done, target: request.target, left })}</summary>
      <p>{ask}</p>
    </details>
  );
};
