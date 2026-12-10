import { peoplesOf, ALLY_UPKEEP, attitudeLevel, GOODS, isExplored, rivalBid, type Colony, TRIBE_INFO, type GameState, type Good } from "@mare/engine";
import type { Dispatch } from "react";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { ATTITUDE_KEYS, GOOD_NAME_KEYS, NATION_NAME_KEYS, TRIBE_NAME_KEYS, STANCE_KEYS, STANCE_TEXT_KEYS } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";
import { Flag } from "./Flag.tsx";

interface KnownWorldProps {
  readonly game: GameState;
  readonly dispatch: Dispatch<UiAction>;
}

/** Bens que fazem sentido vender a uma colônia rival. */
const TRADE_GOODS: readonly Good[] = GOODS.filter((good) => good !== "food" && good !== "lumber");

/** O que já se sabe do Novo Mundo: aldeias e colônias estrangeiras vistas, e o que pedem. */
export const KnownWorld = ({ game, dispatch }: KnownWorldProps) => {
  const t = useTranslate();
  const me = game.currentPlayerId;
  const villages = game.settlements.filter((s) => isExplored(game, me, s.position)).sort((a, b) => a.tribe.localeCompare(b.tribe));
  // Só os povos de que já se viu alguma aldeia.
  const peoples = peoplesOf(game).filter((people) => villages.some((v) => v.tribe === people.tribe));
  const foreign = game.colonies.filter((c) => c.owner !== me && isExplored(game, me, c.position));

  // Quantas aldeias conhecidas querem cada bem: a lista de compras na metrópole.
  const demand = new Map<Good, number>();
  for (const village of villages) for (const good of TRIBE_INFO[village.tribe].wants) demand.set(good, (demand.get(good) ?? 0) + 1);
  const wanted = [...demand.entries()].sort((a, b) => b[1] - a[1]);
  // Os dois bens que esta colônia rival paga melhor, para escolher onde vender.
  const bestPaying = (colony: Colony): { good: Good; price: number }[] =>
    TRADE_GOODS.map((good) => ({ good, price: rivalBid(game, colony, good, me) }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 2);

  return (
    <section className="known-world" aria-label={t("known.title")}>
      <h2 className="known-world__title">{t("known.title")}</h2>
      {villages.length === 0 && foreign.length === 0 && <p className="letter__note">{t("known.empty")}</p>}

      {wanted.length > 0 && (
        <p className="known-world__wanted">
          {t("known.wanted")}{" "}
          {wanted.map(([good, count]) => (
            <span key={good} className="known-world__good">
              <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" /> {t(GOOD_NAME_KEYS[good])} ×{count}
            </span>
          ))}
        </p>
      )}

      {peoples.length > 0 && (
        <ul className="known-world__peoples">
          {peoples.map((people) => (
            <li key={people.tribe} className={`people people--${people.stance}`}>
              <strong>{t(TRIBE_NAME_KEYS[people.tribe])}</strong> · {t(STANCE_KEYS[people.stance])}: {t(STANCE_TEXT_KEYS[people.stance])}
            </li>
          ))}
        </ul>
      )}

      {villages.length > 0 && (
        <ul className="known-world__list">
          {villages.map((village) => {
            const info = TRIBE_INFO[village.tribe];
            const level = attitudeLevel(village.attitude);
            return (
              <li key={village.id}>
                <button type="button" className="known-world__row" onClick={() => dispatch({ type: "showOnMap", position: village.position })}>
                  <span className="known-world__name">
                    {t(info.cities ? "settlement.city" : "settlement.village")} {t(TRIBE_NAME_KEYS[village.tribe])}
                  </span>
                  <span className={`attitude attitude--${level}`}>
                    {village.ally === me ? `${t("known.ally")} · ` : ""}
                    {t(ATTITUDE_KEYS[level])}
                  </span>
                  <span className="known-world__trade">
                    <img className="pixel-icon" src={goodIcon(info.sells)} width={14} height={14} alt="" />{" "}
                    {t("known.sells", { good: t(GOOD_NAME_KEYS[info.sells]).toLowerCase() })} ·{" "}
                    {t("known.wants", { goods: info.wants.map((good) => t(GOOD_NAME_KEYS[good]).toLowerCase()).join(", ") })}
                  </span>
                </button>
                {village.ally === me && game.turn >= village.allyDue && (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "giftAlly", settlementId: village.id })}>
                    {t("settlement.allyGift", { gold: ALLY_UPKEEP })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {foreign.length > 0 && (
        <ul className="known-world__list">
          {foreign.map((colony) => {
            const owner = game.players.find((p) => p.id === colony.owner);
            if (owner === undefined) return null;
            return (
              <li key={colony.id}>
                <button type="button" className="known-world__row" onClick={() => dispatch({ type: "showOnMap", position: colony.position })}>
                  <span className="known-world__name">
                    <Flag nation={owner.nation} scale={2} /> {colony.name}
                  </span>
                  <span className="known-world__trade">
                    {t("known.colonyOf", { nation: t(NATION_NAME_KEYS[owner.nation]) })} · {t("known.paysWell")}{" "}
                    {bestPaying(colony).map(({ good, price }) => (
                      <span key={good} className="known-world__good">
                        <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" /> {t(GOOD_NAME_KEYS[good]).toLowerCase()} {price}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="letter__note">{t("known.hint")}</p>
    </section>
  );
};
