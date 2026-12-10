import { EMBASSY_PRICE, isExplored, relationOf, type GameState } from "@mare/engine";
import { useState, type Dispatch } from "react";
import { GOVERNOR_KEYS } from "../i18n/cast.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../i18n/names.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Flag } from "./Flag.tsx";
import { ColonyDeals } from "./ColonyDeals.tsx";
import { Journal } from "./Journal.tsx";
import { KnownWorld } from "./KnownWorld.tsx";

interface DiplomacyScreenProps {
  readonly game: GameState;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

/** Gabinete de diplomacia: paz, guerra e tensão com cada potência rival. */
/** Valor do presente em ouro oferecido pela tela de diplomacia. */
const GOLD_GIFT = 200;

export const DiplomacyScreen = ({ game, journal, dispatch }: DiplomacyScreenProps) => {
  const t = useTranslate();
  const [dealsWith, setDealsWith] = useState<string | null>(null);
  const me = game.players.find((p) => p.id === game.currentPlayerId);
  // Só aparecem as potências já encontradas: colônia avistada, guerra declarada ou embaixada.
  const rivals = game.players.filter(
    (p) =>
      p.id !== game.currentPlayerId &&
      (game.colonies.some((c) => c.owner === p.id && isExplored(game, game.currentPlayerId, c.position)) ||
        relationOf(game, game.currentPlayerId, p.id)?.stance === "war" ||
        me?.embassies.includes(p.id) === true)
  );

  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("diplomacy.title")} onClick={() => dispatch({ type: "closeDiplomacy" })}>
      <article className="letter diplomacy" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">{t("diplomacy.title")}</h1>
        <Journal entries={journal} className="colony__journal" />
        <ul className="diplomacy__list">
          {rivals.map((rival) => {
            const relation = relationOf(game, game.currentPlayerId, rival.id);
            if (relation === null) return null;
            const atWar = relation.stance === "war";
            return (
              <li key={rival.id} className={`diplomacy__row${atWar ? " diplomacy__row--war" : ""}`}>
                <Flag nation={rival.nation} scale={3} />
                <div className="diplomacy__info">
                  <span className="diplomacy__name">{t(NATION_NAME_KEYS[rival.nation])}</span>
                  <span className="diplomacy__governor">{t("cast.governorOf", { name: t(GOVERNOR_KEYS[rival.nation]), nation: t(NATION_NAME_KEYS[rival.nation]) })}</span>
                  <span className="diplomacy__stance">{t(atWar ? "diplomacy.war" : "diplomacy.peace")}</span>
                  <span className="diplomacy__tension" aria-label={`${t("diplomacy.tension")} ${relation.tension}`}>
                    <span className="progress__bar">
                      <span className="progress__fill diplomacy__fill" style={{ width: `${relation.tension}%` }} />
                    </span>
                  </span>
                  {relation.treaty !== null && <span className="diplomacy__treaty">{t("diplomacy.treatySince", { year: game.year - (game.turn - relation.treaty) })}</span>}
                  {me?.embassies.includes(rival.id) === true && (
                    <span className="diplomacy__treasury">
                      {t("diplomacy.treasury", { gold: rival.gold, colonies: game.colonies.filter((c) => c.owner === rival.id).length })}
                    </span>
                  )}
                </div>
                <div className="diplomacy__actions">
                {me?.embassies.includes(rival.id) !== true && (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "openEmbassy", rivalId: rival.id })}>
                    {t("diplomacy.embassy", { gold: EMBASSY_PRICE })}
                  </button>
                )}
                {!atWar && relation.treaty === null && (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "proposeTreaty", rivalId: rival.id })}>
                    {t("diplomacy.proposeTreaty")}
                  </button>
                )}
                {relation.treaty !== null && (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "renounceTreaty", rivalId: rival.id })}>
                    {t("diplomacy.renounceTreaty")}
                  </button>
                )}
                <button type="button" className="ink-button" onClick={() => dispatch({ type: "sendGold", rivalId: rival.id, gold: GOLD_GIFT })}>
                  {t("diplomacy.gift", { gold: GOLD_GIFT })}
                </button>
                {!atWar && rival.ai && (
                  <button type="button" className="ink-button" aria-expanded={dealsWith === rival.id} onClick={() => setDealsWith(dealsWith === rival.id ? null : rival.id)}>
                    {t("deals.open")}
                  </button>
                )}
                {atWar ? (
                  <button type="button" className="ink-button" onClick={() => dispatch({ type: "proposePeace", rivalId: rival.id })}>
                    {t("diplomacy.proposePeace")}
                  </button>
                ) : (
                  <button type="button" className="ink-button ink-button--danger" onClick={() => dispatch({ type: "declareWar", rivalId: rival.id })}>
                    {t("diplomacy.declareWar")}
                  </button>
                )}
                </div>
                {dealsWith === rival.id && !atWar && <ColonyDeals game={game} rivalId={rival.id} dispatch={dispatch} />}
              </li>
            );
          })}
        </ul>
        {rivals.length === 0 && <p className="letter__note">{t("diplomacy.noneMet")}</p>}
        <p className="letter__note">{t("diplomacy.hint")}</p>
        <KnownWorld game={game} dispatch={dispatch} />
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeDiplomacy" })}>
            {t("settlement.close")}
          </button>
        </div>
      </article>
    </div>
  );
};
