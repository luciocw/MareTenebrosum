import {
  findPlayer,
  LAND_PRICE,
  GUIDE_PRICE,
  GOODS_GIFT_AMOUNT,
  ATTITUDE_FRIENDLY,
  ALLIANCE_GOLD,
  ALLY_UPKEEP,
  amountOf,
  attitudeLevel,
  peopleStanding,
  chebyshevDistance,
  GIFT_GOLD,
  GOODS,
  nativeAsk,
  nativeBid,
  TRIBE_INFO,
  UNIT_INFO,
  type GameState,
  type Settlement,
  type Unit
} from "@mare/engine";
import type { Dispatch } from "react";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { ATTITUDE_KEYS, GOOD_NAME_KEYS, SKILL_KEYS, TRIBE_NAME_KEYS, NATION_NAME_KEYS, STANCE_TEXT_KEYS } from "../i18n/names.ts";
import { settlementImage } from "../map/textures.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";

interface SettlementDialogProps {
  readonly game: GameState;
  readonly settlement: Settlement;
  readonly unit: Unit | null;
  readonly confirmAttack: boolean;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

/** Diálogo com a aldeia: quem é, como está a relação, e o que a unidade ao lado pode fazer. */
export const SettlementDialog = ({ game, settlement, unit, confirmAttack, journal, dispatch }: SettlementDialogProps) => {
  const t = useTranslate();
  const info = TRIBE_INFO[settlement.tribe];
  const tribe = t(TRIBE_NAME_KEYS[settlement.tribe]);
  const level = attitudeLevel(settlement.attitude);
  const people = peopleStanding(game, settlement.tribe);
  const adjacent = unit !== null && unit.carriedBy === null && unit.europe === null && chebyshevDistance(unit.position, settlement.position) === 1;
  // Navio ou carroça: quem carrega mercadorias pode negociar.
  const isShip = unit !== null && UNIT_INFO[unit.kind].cargoSlots > 0;
  const goodsAboard = unit === null ? [] : GOODS.filter((good) => amountOf(unit.goods, good) > 0);
  const allyNation = settlement.ally === null ? null : (findPlayer(game, settlement.ally)?.nation ?? null);
  const missionNation = settlement.mission === null ? null : (findPlayer(game, settlement.mission)?.nation ?? null);

  return (
    <div className="letter-backdrop" role="dialog" aria-label={tribe} onClick={() => dispatch({ type: "closeSettlement" })}>
      <article className="letter settlement" onClick={(event) => event.stopPropagation()}>
        <header className="settlement__header">
          <img className="pixel-icon" src={settlementImage(settlement.tribe)} width={48} height={48} alt="" />
          <div>
            <h1 className="letter__title settlement__title">
              {t("settlement.title", { kind: t(info.cities ? "settlement.city" : "settlement.village"), tribe })}
            </h1>
            <span className={`attitude attitude--${level}`}>{t("settlement.attitude", { level: t(ATTITUDE_KEYS[level]).toLowerCase() })}</span>
            <span className="settlement__people">
              {t("people.line", { tribe, villages: people.villages })} {t(STANCE_TEXT_KEYS[people.stance])}
            </span>
          </div>
        </header>

        <ul className="settlement__facts">
          <li>{settlement.taught ? t("settlement.taught") : t("settlement.teaches", { skill: t(SKILL_KEYS[info.skill]).toLowerCase() })}</li>
          <li>
            <img className="pixel-icon" src={goodIcon(info.sells)} width={14} height={14} alt="" /> {t("settlement.sells", { good: t(GOOD_NAME_KEYS[info.sells]).toLowerCase() })}
          </li>
          <li>{t("settlement.wants", { goods: info.wants.map((good) => t(GOOD_NAME_KEYS[good]).toLowerCase()).join(", ") })}</li>
          {settlement.visited && <li>{t("settlement.visited")}</li>}
          {missionNation !== null && <li>{t("settlement.hasMission", { nation: t(NATION_NAME_KEYS[missionNation]) })}</li>}
          {allyNation !== null && <li>{t("settlement.allyOf", { nation: t(NATION_NAME_KEYS[allyNation]) })}</li>}
          {settlement.ally === game.currentPlayerId && game.turn >= settlement.allyDue && (
            <li>
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "giftAlly", settlementId: settlement.id })}>
                {t("settlement.allyGift", { gold: ALLY_UPKEEP })}
              </button>
            </li>
          )}
          {unit !== null && settlement.landGranted.includes(unit.owner) && <li>{t("settlement.landGranted")}</li>}
        </ul>

        <Journal entries={journal} className="colony__journal" />

        {!adjacent && <p className="letter__note">{t("settlement.approach")}</p>}

        {adjacent && unit !== null && !isShip && <p className="letter__note">{t("settlement.tradeHow")}</p>}

        {adjacent && unit !== null && (
          <div className="settlement__actions">
            {unit.kind === "scout" && !settlement.visited && (
              <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "speakToChief" })}>
                {t("settlement.speak")}
              </button>
            )}
            {unit.kind === "colonist" && unit.skill === null && !settlement.taught && (
              <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "learnSkill" })}>
                {t("settlement.learn")}
              </button>
            )}
            {isShip &&
              goodsAboard.map((good) => (
                <button key={good} type="button" className="ink-button" onClick={() => dispatch({ type: "sellToSettlement", good })}>
                  <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" />{" "}
                  {t("settlement.sellGood", { good: t(GOOD_NAME_KEYS[good]).toLowerCase(), price: nativeBid(game, settlement, good) })}
                </button>
              ))}
            {isShip && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "buyFromSettlement" })}>
                {t("settlement.buy", { good: t(GOOD_NAME_KEYS[info.sells]).toLowerCase(), price: nativeAsk(game, settlement) })}
              </button>
            )}
            {unit.kind === "missionary" && settlement.mission === null && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "foundMission" })}>
                {t("settlement.mission")}
              </button>
            )}
            {unit.kind === "colonist" && settlement.mission === null && <p className="colony__hint">{t("settlement.missionNeedsMissionary")}</p>}
            {isShip &&
              goodsAboard.map((good) => (
                <button key={`gift-${good}`} type="button" className="ink-button" onClick={() => dispatch({ type: "giveGoods", good })}>
                  <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" />{" "}
                  {t("settlement.giveGoods", { amount: Math.min(GOODS_GIFT_AMOUNT, amountOf(unit.goods, good)), good: t(GOOD_NAME_KEYS[good]).toLowerCase() })}
                </button>
              ))}
            {!settlement.landGranted.includes(unit.owner) && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "buyLand" })}>
                {t("settlement.buyLand", { gold: LAND_PRICE })}
              </button>
            )}
            {settlement.attitude >= ATTITUDE_FRIENDLY && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "hireGuide" })}>
                {t("settlement.guide", { gold: GUIDE_PRICE })}
              </button>
            )}
            {settlement.ally === null && settlement.attitude >= ATTITUDE_FRIENDLY && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "formAlliance" })}>
                {t("settlement.alliance", { gold: ALLIANCE_GOLD })}
              </button>
            )}
            {unit.kind === "soldier" && (
              <button type="button" className="ink-button" onClick={() => dispatch({ type: "demandTribute" })}>
                {t("settlement.tribute")}
              </button>
            )}
            <button type="button" className="ink-button" onClick={() => dispatch({ type: "giveGift" })}>
              {t("settlement.gift", { gold: GIFT_GOLD })}
            </button>
            {unit.kind === "soldier" &&
              (confirmAttack ? (
                <span className="settlement__confirm">
                  <span>{t("settlement.attackWarning", { tribe })}</span>
                  <button type="button" className="ink-button ink-button--danger" onClick={() => dispatch({ type: "attackSettlement" })}>
                    {t("settlement.confirmAttack")}
                  </button>
                </span>
              ) : (
                <button type="button" className="ink-button ink-button--danger" onClick={() => dispatch({ type: "requestAttack" })}>
                  {t("settlement.attack")}
                </button>
              ))}
          </div>
        )}

        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeSettlement" })}>
            {t("settlement.close")}
          </button>
        </div>
      </article>
    </div>
  );
};
