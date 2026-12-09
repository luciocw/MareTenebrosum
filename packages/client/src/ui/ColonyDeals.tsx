import { isExplored, purchaseAsk, saleOffer, type GameState, type PlayerId } from "@mare/engine";
import { useState, type Dispatch } from "react";
import { goldIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import type { UiAction } from "../state/uiReducer.ts";

interface ColonyDealsProps {
  readonly game: GameState;
  readonly rivalId: PlayerId;
  readonly dispatch: Dispatch<UiAction>;
}

/** Mesa de negociação de colônias com uma rival: vender, comprar ou trocar. */
export const ColonyDeals = ({ game, rivalId, dispatch }: ColonyDealsProps) => {
  const t = useTranslate();
  const [mineId, setMineId] = useState<string | null>(null);
  const [theirsId, setTheirsId] = useState<string | null>(null);
  const me = game.currentPlayerId;
  const mine = game.colonies.filter((c) => c.owner === me);
  const theirs = game.colonies.filter((c) => c.owner === rivalId && isExplored(game, me, c.position));

  return (
    <div className="deals">
      <h3 className="deals__title">{t("deals.sell")}</h3>
      <ul className="deals__list">
        {mine.map((colony) => {
          const offer = saleOffer(game, colony.id, rivalId);
          return (
            <li key={colony.id} className={`deals__row${mineId === colony.id ? " deals__row--picked" : ""}`}>
              <button type="button" className="deals__pick" aria-pressed={mineId === colony.id} onClick={() => setMineId(mineId === colony.id ? null : colony.id)}>
                {colony.name}
              </button>
              {"price" in offer ? (
                <button type="button" className="ink-button" onClick={() => dispatch({ type: "sellColony", colonyId: colony.id, rivalId })}>
                  <img className="pixel-icon" src={goldIcon()} width={12} height={12} alt="" /> {t("deals.sellFor", { gold: offer.price })}
                </button>
              ) : (
                <span className="deals__why">{t(`deals.why.${offer.error}`)}</span>
              )}
            </li>
          );
        })}
      </ul>

      <h3 className="deals__title">{t("deals.buy")}</h3>
      {theirs.length === 0 && <p className="letter__note">{t("deals.noneKnown")}</p>}
      <ul className="deals__list">
        {theirs.map((colony) => {
          const ask = purchaseAsk(game, colony.id);
          return (
            <li key={colony.id} className={`deals__row${theirsId === colony.id ? " deals__row--picked" : ""}`}>
              <button type="button" className="deals__pick" aria-pressed={theirsId === colony.id} onClick={() => setTheirsId(theirsId === colony.id ? null : colony.id)}>
                {colony.name}
              </button>
              {"price" in ask ? (
                <button type="button" className="ink-button" onClick={() => dispatch({ type: "buyColony", colonyId: colony.id })}>
                  <img className="pixel-icon" src={goldIcon()} width={12} height={12} alt="" /> {t("deals.buyFor", { gold: ask.price })}
                </button>
              ) : (
                <span className="deals__why">{t(`deals.why.${ask.error}`)}</span>
              )}
            </li>
          );
        })}
      </ul>

      <p className="letter__note">{t("deals.swapHint")}</p>
      <button
        type="button"
        className="ink-button"
        disabled={mineId === null || theirsId === null}
        onClick={() => {
          if (mineId === null || theirsId === null) return;
          dispatch({ type: "swapColonies", mineId, theirsId });
          setMineId(null);
          setTheirsId(null);
        }}
      >
        {t("deals.swap")}
      </button>
    </div>
  );
};
