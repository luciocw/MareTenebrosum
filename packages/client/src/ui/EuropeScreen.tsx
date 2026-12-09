import {
  amountOf,
  askPrice,
  bidPrice,
  boycottFine,
  cargoOf,
  findPlayer,
  freeSlots,
  GOODS,
  PURCHASABLE,
  immigrationCost,
  recruitCost,
  UNIT_INFO,
  unitPrice,
  unitsInEurope,
  type GameState,
  type Unit
} from "@mare/engine";
import { useState, type Dispatch } from "react";
import { ScreenTabs } from "./ScreenTabs.tsx";
import { goldIcon, goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { EUROPE_PORT_KEYS, GOOD_NAME_KEYS, RECRUIT_KEYS, SKILL_KEYS, unitNameKey } from "../i18n/names.ts";
import type { MessageKey } from "../i18n/ptBR.ts";
import { unitImage } from "../map/textures.ts";
import type { JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";
import { Flag } from "./Flag.tsx";

interface EuropeScreenProps {
  readonly game: GameState;
  readonly shipId: string | null;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

const Icon = ({ src, size = 16 }: { readonly src: string; readonly size?: number }) => (
  <img className="pixel-icon" src={src} width={size} height={size} alt="" draggable={false} />
);

/** O porto da metrópole: navios no cais, mercado e recrutas. */
/** Nome do colono no cais: o ofício, a origem (servo, condenado) ou só o tipo de unidade. */
const unitLabel = (game: GameState, unit: Unit): MessageKey => {
  if (unit.skill !== null) return SKILL_KEYS[unit.skill];
  if (unit.origin === "servant") return RECRUIT_KEYS.servant.name;
  if (unit.origin === "convict") return RECRUIT_KEYS.convict.name;
  if (unit.origin === "convert") return "recruit.convert";
  return unitNameKey(game.campaign, unit.kind);
};

export const EuropeScreen = ({ game, shipId, journal, dispatch }: EuropeScreenProps) => {
  const t = useTranslate();
  const [tab, setTab] = useState<"docks" | "market" | "recruits">(shipId === null ? "docks" : "market");
  const player = findPlayer(game, game.currentPlayerId);
  if (player === null) return null;

  const inEurope = unitsInEurope(game, player.id);
  const docked = inEurope.filter((unit) => unit.europe?.status === "docked" && UNIT_INFO[unit.kind].domain === "sea");
  const sailing = inEurope.filter((unit) => unit.europe !== null && unit.europe.status !== "docked");
  const recruits = inEurope.filter((unit) => unit.europe?.status === "docked" && UNIT_INFO[unit.kind].domain === "land");
  const ship = docked.find((unit) => unit.id === shipId) ?? null;
  const port = t(EUROPE_PORT_KEYS[player.nation]);

  const hold = (unit: Unit) => {
    const slots = UNIT_INFO[unit.kind].cargoSlots;
    return t("europe.hold", { used: slots - freeSlots(game, unit), slots });
  };

  return (
    <div className="colony europe" role="dialog" aria-label={t("europe.title", { port })}>
      <div className="colony__sheet">
        <header className="colony__header">
          <Flag nation={player.nation} scale={4} />
          <div className="colony__title">
            <h1>{t("europe.title", { port })}</h1>
            <span className="colony__population">
              <Icon src={goldIcon()} size={14} /> {t("europe.treasury", { gold: player.gold, rate: player.taxRate })}
            </span>
          </div>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeEurope" })}>
            {t("colony.back")}
          </button>
        </header>

        <Journal entries={journal} className="colony__journal" />

        <ScreenTabs
          tabs={[
            { id: "docks", label: t("europe.docks") },
            { id: "market", label: t("europe.market") },
            { id: "recruits", label: t("europe.recruits") }
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="colony__columns" data-tab={tab}>
          <section className="colony__section" data-pane="docks">
            <h2>{t("europe.docks")}</h2>
            {docked.length === 0 && <p className="colony__hint">{t("europe.noShips", { port: t(EUROPE_PORT_KEYS[player.nation]) })}</p>}
            <ul className="dock">
              {docked.map((unit) => (
                <li key={unit.id} className={`berth${unit.id === shipId ? " berth--chosen" : ""}`}>
                  <div className="berth__head">
                    <Icon src={unitImage(unit.kind, player.nation, game.campaign)} size={32} />
                    <span className="berth__name">{t(unitNameKey(game.campaign, unit.kind))}</span>
                    <span className="numeral berth__hold">{hold(unit)}</span>
                    {unit.id === shipId ? (
                      <span className="berth__chosen">{t("europe.chosen")}</span>
                    ) : (
                      <button type="button" className="ink-button ink-button--small" onClick={() => {
                          dispatch({ type: "chooseEuropeShip", shipId: unit.id });
                          setTab("market");
                        }}
                      >
                        {t("europe.selectShip")}
                      </button>
                    )}
                  </div>
                  <div className="berth__cargo">
                    {GOODS.filter((good) => amountOf(unit.goods, good) > 0).map((good) => (
                      <span key={good} className="numeral cargo-chip">
                        <Icon src={goodIcon(good)} size={14} /> {amountOf(unit.goods, good)}
                      </span>
                    ))}
                    {cargoOf(game, unit.id).map((passenger) => (
                      <span key={passenger.id} className="cargo-chip">
                        <Icon src={unitImage(passenger.kind, player.nation, game.campaign)} size={20} />
                        <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "leaveShipInEurope", unitId: passenger.id })}>
                          {t("europe.disembark")}
                        </button>
                      </span>
                    ))}
                  </div>
                  <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "sailToNewWorld", shipId: unit.id })}>
                    {t("europe.sail")}
                  </button>
                </li>
              ))}
            </ul>
            {sailing.length > 0 && (
              <>
                <h2>{t("europe.atSea")}</h2>
                <ul className="dock">
                  {sailing.map((unit) => (
                    <li key={unit.id} className="dock__row">
                      <Icon src={unitImage(unit.kind, player.nation, game.campaign)} size={24} />
                      <span className="colony__hint">
                        {t(unit.europe?.status === "outbound" ? "europe.outbound" : "europe.inbound", {
                          ship: t(unitNameKey(game.campaign, unit.kind)),
                          turns: unit.europe?.turnsLeft ?? 0
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="colony__section" data-pane="market">
            <h2>{t("europe.market")}</h2>
            {ship === null && <p className="colony__hint">{t("europe.marketHint")}</p>}
            <div className="market-scroll">
            <table className="ledger-table market">
              <thead>
                <tr>
                  <th />
                  <th>{t("europe.sellPrice")}</th>
                  <th>{t("europe.buyPrice")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {GOODS.map((good) => {
                  const boycotted = player.boycotts.includes(good);
                  const aboard = ship === null ? 0 : amountOf(ship.goods, good);
                  return (
                    <tr key={good} className={boycotted ? "market__boycotted" : undefined}>
                      <th scope="row">
                        <Icon src={goodIcon(good)} size={16} /> {t(GOOD_NAME_KEYS[good])}
                      </th>
                      <td className="numeral">{bidPrice(player.market, good)}</td>
                      <td className="numeral">{askPrice(player.market, good)}</td>
                      <td className="market__actions">
                        {boycotted ? (
                          <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "liftBoycott", good })}>
                            {t("europe.liftBoycott", { fine: boycottFine(player, good) })}
                          </button>
                        ) : (
                          ship !== null && (
                            <>
                              {aboard > 0 && (
                                <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "sell", good, amount: aboard })}>
                                  {t("europe.sell")} <span className="numeral">{aboard}</span>
                                </button>
                              )}
                              <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "buy", good, amount: 100 })}>
                                {t("europe.buy")} <span className="numeral">100</span>
                              </button>
                            </>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </section>

          <section className="colony__section" data-pane="recruits">
            <h2>{t("europe.recruits")}</h2>
            {recruits.length === 0 && <p className="colony__hint">{t("europe.noRecruits")}</p>}
            <ul className="dock">
              {recruits.map((unit) => (
                <li key={unit.id} className="dock__row">
                  <Icon src={unitImage(unit.kind, player.nation, game.campaign)} size={32} />
                  <span>{t(unitLabel(game, unit))}</span>
                  {ship !== null && (
                    <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "boardInEurope", unitId: unit.id, shipId: ship.id })}>
                      {t("europe.board")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <h3 className="docks__title">{t("docks.title")}</h3>
            {player.recruitPool[0] !== undefined && (
              <p className="colony__hint">
                {t("docks.faith", {
                  crosses: Math.floor(player.crosses),
                  cost: immigrationCost(player.immigrantsArrived),
                  recruit: t(RECRUIT_KEYS[player.recruitPool[0]].name)
                })}
              </p>
            )}
            <div className="projects">
              {player.recruitPool.map((profile, slot) => {
                const price = recruitCost(player.recruitPrice, profile);
                return (
                  <button
                    key={`${slot}-${profile}`}
                    type="button"
                    className="project recruit"
                    onClick={() => dispatch({ type: "hireRecruit", slot })}
                    disabled={player.gold < price}
                  >
                    <span className="recruit__name">{t(RECRUIT_KEYS[profile].name)}</span>
                    <span className="recruit__note">{t(RECRUIT_KEYS[profile].note)}</span>
                    <span className="numeral project__cost">
                      <Icon src={goldIcon()} size={12} /> {price}
                    </span>
                  </button>
                );
              })}
            </div>
            <h3 className="docks__title">{t("docks.fixed")}</h3>
            <div className="projects">
              {PURCHASABLE.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="project"
                  onClick={() => dispatch({ type: "purchase", kind })}
                  disabled={player.gold < unitPrice(player, kind)}
                >
                  <span>
                    <Icon src={unitImage(kind, player.nation, game.campaign)} size={24} /> {t("europe.hire")}: {t(unitNameKey(game.campaign, kind))}
                  </span>
                  <span className="numeral project__cost">
                    <Icon src={goldIcon()} size={12} /> {unitPrice(player, kind)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
