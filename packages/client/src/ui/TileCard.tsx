import {
  attitudeLevel,
  colonyAt,
  findPlayer,
  isExplored,
  isPlowed,
  hasRoad,
  settlementAt,
  terrainAt,
  tileGoods,
  tileYield,
  treatyPartnerAt,
  rumorAt,
  unitsAt,
  visibleTiles,
  type GameState,
  type Position
} from "@mare/engine";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { useSafeBackdrop } from "./useSafeBackdrop.ts";
import { ATTITUDE_KEYS, NATION_NAME_KEYS, TERRAIN_NAME_KEYS, TRIBE_NAME_KEYS, unitNameKey } from "../i18n/names.ts";

interface TileCardProps {
  readonly game: GameState;
  readonly position: Position;
  readonly onClose: () => void;
}

/** Cartão de informações de um tile: terreno, o que rende e quem está lá. */
export const TileCard = ({ game, position, onClose }: TileCardProps) => {
  const t = useTranslate();
  const closeFromBackdrop = useSafeBackdrop(onClose);
  const me = game.currentPlayerId;
  const explored = isExplored(game, me, position);
  const terrain = terrainAt(game.map, position);
  const seen = visibleTiles(game, me).has(position.y * game.map.width + position.x);
  const colony = colonyAt(game, position);
  const settlement = settlementAt(game, position);
  const units = seen ? unitsAt(game, position).filter((u) => u.carriedBy === null && u.work === null && u.europe === null) : [];
  const nationOf = (owner: string) => findPlayer(game, owner)?.nation ?? null;

  return (
    <div className="sheet-backdrop" role="dialog" aria-label={t("inspect.title")} onClick={closeFromBackdrop}>
      <section className="sheet tile-card" onClick={(event) => event.stopPropagation()}>
        <span className="sheet__grip" aria-hidden="true" />
        {!explored || terrain === null ? (
          <h2 className="sheet__title">{t("inspect.unknown")}</h2>
        ) : (
          <>
            <h2 className="sheet__title">{t(TERRAIN_NAME_KEYS[terrain])}</h2>
            <div className="tile-goods">
              <span>{t("inspect.yields")}</span>
              {tileGoods(terrain).map((good) => (
                <span key={good} className="cargo-chip numeral">
                  <img className="pixel-icon" src={goodIcon(good)} width={14} height={14} alt="" /> {tileYield(terrain, good)}
                </span>
              ))}
            </div>
            {(hasRoad(game, position) || isPlowed(game, position)) && (
              <p className="ledger__note">
                {[hasRoad(game, position) ? t("inspect.road") : null, isPlowed(game, position) ? t("inspect.plowed") : null]
                  .filter((text) => text !== null)
                  .join(" · ")}
              </p>
            )}
            {colony !== null && (
              <p>
                {t("inspect.colony", {
                  colony: colony.name,
                  nation: (() => {
                    const nation = nationOf(colony.owner);
                    return nation === null ? "" : t(NATION_NAME_KEYS[nation]);
                  })()
                })}
              </p>
            )}
            {settlement !== null && (
              <p>
                {t("inspect.settlement", {
                  tribe: t(TRIBE_NAME_KEYS[settlement.tribe]),
                  attitude: t(ATTITUDE_KEYS[attitudeLevel(settlement.attitude)]).toLowerCase()
                })}
              </p>
            )}
            {units.length > 0 && (
              <ul className="tile-card__units">
                {units.map((unit) => {
                  const nation = nationOf(unit.owner);
                  return (
                    <li key={unit.id}>
                      {t(unitNameKey(game.campaign, unit.kind))}
                      {nation !== null && unit.owner !== me
                        ? ` · ${unit.kind === "privateer" ? t("inspect.flagless") : t(NATION_NAME_KEYS[nation])}`
                        : ""}
                      {unit.fortified ? ` · ${t("action.fortify").toLowerCase()}` : ""}
                    </li>
                  );
                })}
              </ul>
            )}
            {!seen && <p className="ledger__note">{t("inspect.notSeen")}</p>}
            {isExplored(game, me, position) && rumorAt(game, position) && <p className="ledger__note">{t("inspect.rumor")}</p>}
            {(() => {
              const partner = treatyPartnerAt(game, me, position);
              const nation = partner === null ? null : nationOf(partner);
              return nation === null ? null : <p className="ledger__note">{t("inspect.treatyZone", { nation: t(NATION_NAME_KEYS[nation]) })}</p>;
            })()}
          </>
        )}
        <button type="button" className="ink-button sheet__close" onClick={onClose}>
          {t("menu.close")}
        </button>
      </section>
    </div>
  );
};
