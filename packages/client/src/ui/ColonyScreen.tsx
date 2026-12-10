import {
  colonyOutlook,
  defaultTileGood,
  COLONY_FOCUSES,
  previewAssignment,
  type PreviewChange,
  foodForecast,
  CONTENT_BELLS,
  TEACH_TURNS,
  amountOf,
  BUILDING_INFO,
  buildableOptions,
  canBuildWagon,
  WAGON_HAMMERS,
  ARTILLERY_HAMMERS,
  ARTILLERY_TOOLS,
  canBuildArtillery,
  type ConstructionTarget,
  buildingLevel,
  cargoOf,
  colonyProduction,
  findPlayer,
  GOODS,
  isWaterAt,
  rebelPercent,
  MUSKETS_PER_SOLDIER,
  nextLevelCost,
  samePosition,
  storageCapacity,
  terrainAt,
  tileGoods,
  tileYield,
  UNIT_INFO,
  visitorsOf,
  workersOf,
  type BuildingKind,
  type Colony,
  type GameState,
  type NationId,
  type Position,
  type Unit
} from "@mare/engine";
import { useState, type Dispatch } from "react";
import { ScreenTabs } from "./ScreenTabs.tsx";
import { buildingBenefit } from "./buildingBenefit.ts";
import { goodIcon } from "../art/goods.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import { buildingNameKey, GOOD_NAME_KEYS, TERRAIN_NAME_KEYS, unitNameKey, unitTitleKey } from "../i18n/names.ts";
import { colonyImage, hash, TERRAIN_VARIANTS, terrainImage, unitImage } from "../map/textures.ts";
import type { ColonyTab, JournalEntry, UiAction } from "../state/uiReducer.ts";
import { Journal } from "./Journal.tsx";

interface ColonyScreenProps {
  readonly game: GameState;
  readonly colony: Colony;
  readonly pickId: string | null;
  readonly initialTab: ColonyTab;
  readonly journal: readonly JournalEntry[];
  readonly dispatch: Dispatch<UiAction>;
}

const Icon = ({ src, size = 16, label }: { readonly src: string; readonly size?: number; readonly label?: string }) => (
  <img className="pixel-icon" src={src} width={size} height={size} alt={label ?? ""} title={label} draggable={false} />
);

const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));

const OFFSETS: readonly Position[] = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: dx, y: dy })));

/** Tela da colônia: terras, oficinas, armazém, obra e cais. */
/** Prévia da troca: "comida 4→1 · martelos 0→3", com seta para cima ou para baixo. */
const PreviewLine = ({ changes, label }: { readonly changes: readonly PreviewChange[]; readonly label: string }) => {
  const t = useTranslate();
  if (changes.length === 0) return <span className="preview preview--none">{t("colony.previewNone")}</span>;
  return (
    <span className="preview numeral" aria-label={label}>
      {changes.map((change) => (
        <span key={change.key} className={change.after > change.before ? "preview__up" : "preview__down"}>
          <Icon src={goodIcon(change.key)} size={12} label={t(GOOD_NAME_KEYS[change.key])} />
          {change.before}→{change.after}
        </span>
      ))}
    </span>
  );
};

const previewText = (t: ReturnType<typeof useTranslate>, changes: readonly PreviewChange[]): string =>
  changes.length === 0
    ? t("colony.previewNone")
    : changes.map((c) => `${t(GOOD_NAME_KEYS[c.key])} ${c.before}→${c.after}`).join(" · ");

export const ColonyScreen = ({ game, colony, pickId, initialTab, journal, dispatch }: ColonyScreenProps) => {
  const t = useTranslate();
  const [tab, setTab] = useState<ColonyTab>(initialTab);
  const nation: NationId = findPlayer(game, colony.owner)?.nation ?? "portugal";
  const production = colonyProduction(game, colony);
  const food = foodForecast(game, colony);
  const outlook = colonyOutlook(game, colony);
  const growthText = outlook.wanting
    ? t("outlook.wanting")
    : outlook.growthIn !== null
      ? t("outlook.growth", { turns: outlook.growthIn })
      : food.starvesIn === null
        ? t("outlook.noGrowth")
        : null;
  const build = outlook.construction;
  const buildText =
    build === null
      ? null
      : `${build.turns === null ? t("outlook.buildStalled") : build.turns === 0 ? t("outlook.buildReady") : t("outlook.build", { turns: build.turns })}${
          build.toolsMissing > 0 ? ` ${t("outlook.toolsMissing", { tools: build.toolsMissing })}` : ""
        }`;
  const outlookLine = [growthText, buildText].filter((text): text is string => text !== null);
  const workers = workersOf(game, colony.id);
  const visitors = visitorsOf(game, colony);
  const ships = visitors.filter((unit) => UNIT_INFO[unit.kind].cargoSlots > 0);
  const picked = workers.concat(visitors).find((unit) => unit.id === pickId) ?? null;
  const pickedJob = picked?.work?.job;
  const pickedTerrain = pickedJob?.kind === "tile" ? terrainAt(game.map, pickedJob.position) : null;
  const pickedTile = pickedJob?.kind === "tile" && pickedTerrain !== null ? { terrain: pickedTerrain, good: pickedJob.good } : null;
  const capacity = storageCapacity(colony.buildings);

  const unitButton = (unit: Unit) => (
    <button
      key={unit.id}
      type="button"
      className={`token${unit.id === pickId ? " token--picked" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        dispatch({ type: "pickColonist", unitId: unit.id });
      }}
      title={t(unitTitleKey(game.campaign, unit))}
    >
      <Icon src={unitImage(unit.kind, nation, game.campaign)} size={32} label={t(unitNameKey(game.campaign, unit.kind))} />
      {unit.skill !== null && (
        <span className="token__badge">
          <Icon src={goodIcon(unit.skill)} size={10} />
        </span>
      )}
    </button>
  );

  return (
    <div className="colony" role="dialog" aria-label={colony.name}>
      <div className="colony__sheet">
        <header className="colony__header">
          <Icon src={colonyImage(nation)} size={48} />
          <div className="colony__title">
            <h1>{colony.name}</h1>
            <span className="colony__population">
              {t("colony.population", { count: workers.length })} · {t("colony.rebels", { percent: rebelPercent(game, colony) })}
            </span>
            {food.starvesIn !== null && (
              <span className="colony__famine" role="alert">
                {food.starvesIn === 1
                  ? t("colony.famineNow", { deficit: -food.net })
                  : t("colony.famineSoon", { turns: food.starvesIn, deficit: -food.net })}
              </span>
            )}
            {outlookLine.length > 0 && <span className="colony__outlook">{outlookLine.join(" · ")}</span>}
            {outlook.overflow.map(({ good, turns }) => (
              <span key={good} className="colony__outlook colony__outlook--warn">
                {t("outlook.overflow", { good: t(GOOD_NAME_KEYS[good]), turns })}
              </span>
            ))}
          </div>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "closeColony" })}>
            {t("colony.back")}
          </button>
        </header>

        <Journal entries={journal} className="colony__journal" />

        {workers.length > 1 && (
          <div className="focus" role="group" aria-label={t("focus.title")}>
            <span className="focus__label">{t("focus.title")}</span>
            {COLONY_FOCUSES.map((focus) => (
              <button key={focus} type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "organizeColony", colonyId: colony.id, focus })}>
                {t(`focus.${focus}`)}
              </button>
            ))}
          </div>
        )}

        {picked !== null && (
          <p className="colony__hint colony__hint--active">
            {t("colony.picked", { unit: t(unitNameKey(game.campaign, picked.kind)).toLowerCase() })}
            {picked.work !== null && (
              <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "releaseWork", unitId: picked.id })}>
                {t("colony.release")}
              </button>
            )}
          </p>
        )}
        {pickedTile !== null && (
          <div className="tile-goods" role="group" aria-label={t("colony.produce")}>
            <span>{t("colony.produce")}</span>
            {tileGoods(pickedTile.terrain).map((good) => (
              <button
                key={good}
                type="button"
                className={`ink-button ink-button--small${pickedTile.good === good ? " ink-button--primary" : ""}`}
                aria-pressed={pickedTile.good === good}
                onClick={() => dispatch({ type: "setTileGood", good })}
              >
                <Icon src={goodIcon(good)} size={12} /> {t(GOOD_NAME_KEYS[good])} <span className="numeral">{tileYield(pickedTile.terrain, good)}</span>
              </button>
            ))}
          </div>
        )}

        <ScreenTabs
          tabs={[
            { id: "lands", label: t("colony.lands") },
            { id: "workshops", label: t("colony.workshops") },
            { id: "storage", label: t("colony.storage") },
            { id: "construction", label: t("colony.construction") }
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="colony__columns" data-tab={tab}>
          <section className="colony__section" data-pane="lands">
            <h2>{t("colony.lands")}</h2>
            <div className="lands">
              {OFFSETS.map((offset) => {
                const position = { x: colony.position.x + offset.x, y: colony.position.y + offset.y };
                const terrain = terrainAt(game.map, position);
                const key = `${offset.x},${offset.y}`;
                if (terrain === null) return <div key={key} className="land land--void" />;
                const variant = Math.floor(hash(position.x, position.y, game.seed) * TERRAIN_VARIANTS);
                const isCenter = offset.x === 0 && offset.y === 0;
                const worker = workers.find((w) => w.work?.job.kind === "tile" && samePosition(w.work.job.position, position));
                const job = worker?.work?.job;
                const locked = isWaterAt(game.map, position) && buildingLevel(colony.buildings, "docks") < 1;
                const preview =
                  picked !== null && worker === undefined && !isCenter && !locked
                    ? previewAssignment(game, picked.id, colony.id, { kind: "tile", position, good: defaultTileGood(terrain) })
                    : null;

                return (
                  <button
                    key={key}
                    type="button"
                    className={`land${isCenter ? " land--center" : ""}${worker !== undefined && worker.id === pickId ? " land--picked" : ""}${locked ? " land--locked" : ""}`}
                    style={{ backgroundImage: `url(${terrainImage(terrain, variant)})` }}
                    onClick={() => !isCenter && dispatch({ type: "workTile", position })}
                    disabled={isCenter}
                    title={preview === null ? t(TERRAIN_NAME_KEYS[terrain]) : `${t(TERRAIN_NAME_KEYS[terrain])}: ${previewText(t, preview)}`}
                  >
                    {isCenter ? (
                      <>
                        <Icon src={colonyImage(nation)} size={32} />
                        <span className="land__yield">
                          {GOODS.filter((good) => amountOf(production.center, good) > 0).map((good) => (
                            <span key={good}>
                              <Icon src={goodIcon(good)} size={12} label={t(GOOD_NAME_KEYS[good])} />
                              {amountOf(production.center, good)}
                            </span>
                          ))}
                        </span>
                      </>
                    ) : worker !== undefined && job !== undefined && job.kind === "tile" ? (
                      <>
                        <Icon src={unitImage(worker.kind, nation, game.campaign)} size={32} />
                        <span className="land__yield">
                          <span>
                            <Icon src={goodIcon(job.good)} size={12} label={t(GOOD_NAME_KEYS[job.good])} />
                            {tileYield(terrain, job.good)}
                          </span>
                        </span>
                      </>
                    ) : locked ? (
                      <span className="land__lock">{t("colony.needsDocks")}</span>
                    ) : preview !== null ? (
                      <PreviewLine changes={preview} label={previewText(t, preview)} />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="colony__hint">{t("colony.landsHint")}</p>
          </section>

          <section className="colony__section" data-pane="workshops">
            <h2>{t("colony.workshops")}</h2>
            <ul className="workshops">
              {WORKSHOPS.filter((kind) => buildingLevel(colony.buildings, kind) > 0).map((kind) => {
                  const info = BUILDING_INFO[kind];
                  const level = buildingLevel(colony.buildings, kind);
                  const inside = workers.filter((w) => w.work?.job.kind === "building" && w.work.job.building === kind);
                  const output = production.buildings.find((b) => b.building === kind);
                  const alreadyInside = picked !== null && inside.some((w) => w.id === picked.id);
                  const preview =
                    picked !== null && !alreadyInside && inside.length < info.workerSlots
                      ? previewAssignment(game, picked.id, colony.id, { kind: "building", building: kind })
                      : null;
                  return (
                    <li key={kind}>
                      <div
                        role="button"
                        tabIndex={0}
                        className="workshop"
                        onClick={() => dispatch({ type: "workBuilding", building: kind })}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") dispatch({ type: "workBuilding", building: kind });
                        }}
                      >
                        <span className="workshop__name">{t(buildingNameKey(kind, level))}</span>
                        {preview !== null && (
                          <span className="workshop__preview">
                            {t("colony.previewIf")} <PreviewLine changes={preview} label={previewText(t, preview)} />
                          </span>
                        )}
                        <span className="workshop__slots">
                          {Array.from({ length: info.workerSlots }, (_, i) => {
                            const occupant = inside[i];
                            return occupant === undefined ? (
                              <span key={i} className="slot">{t("colony.slotEmpty")}</span>
                            ) : (
                              unitButton(occupant)
                            );
                          })}
                        </span>
                        {kind === "church" && (
                          <span className="workshop__flow numeral">
                            → <Icon src={goodIcon("crosses")} size={12} label={t("good.crosses")} />
                            {production.crosses}
                          </span>
                        )}
                        {kind === "schoolhouse" && (
                          <span className="workshop__flow numeral">
                            {inside[0]?.skill == null ? t("colony.schoolNeedsTeacher") : t("colony.schoolLessons", { done: colony.lessons, needed: TEACH_TURNS })}
                          </span>
                        )}
                        {kind === "townHall" && (
                          <span className="workshop__flow numeral">
                            → <Icon src={goodIcon("bells")} size={12} label={t("good.bells")} />
                            {production.bells}
                          </span>
                        )}
                        {info.input !== null && info.output !== null && (
                          <span className="workshop__flow numeral">
                            <Icon src={goodIcon(info.input)} size={12} label={t(GOOD_NAME_KEYS[info.input])} />
                            {output?.consumed ?? 0} → <Icon src={goodIcon(info.output)} size={12} label={t(GOOD_NAME_KEYS[info.output])} />
                            {output?.produced ?? 0}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>

          <section className="colony__section" data-pane="storage">
            <h2>{t("colony.storage")}</h2>
            <p className="colony__hint">{t("colony.capacity", { cap: capacity })}</p>
            {production.needs.demand > 0 && (
              <p className={`colony__needs${production.needs.met ? "" : " colony__needs--wanting"}`}>
                {t(production.needs.met ? "colony.needsMet" : "colony.needsWanting", { demand: production.needs.demand, bells: production.needs.demand * CONTENT_BELLS })}
              </p>
            )}
            <table className="ledger-table">
              <thead>
                <tr>
                  <th />
                  <th>{t("colony.stock")}</th>
                  <th>{t("colony.perTurn")}</th>
                </tr>
              </thead>
              <tbody>
                {GOODS.filter((good) => amountOf(colony.storage, good) !== 0 || amountOf(production.net, good) !== 0).map((good) => {
                  const net = amountOf(production.net, good);
                  return (
                    <tr key={good}>
                      <th scope="row">
                        <Icon src={goodIcon(good)} size={16} /> {t(GOOD_NAME_KEYS[good])}
                      </th>
                      <td className="numeral">{amountOf(colony.storage, good)}</td>
                      <td className={`numeral${net < 0 ? " ledger-table__loss" : ""}`}>{signed(net)}</td>
                    </tr>
                  );
                })}
                {production.hammers > 0 && (
                  <tr>
                    <th scope="row">
                      <Icon src={goodIcon("hammers")} size={16} /> {t("good.hammers")}
                    </th>
                    <td className="numeral">{colony.hammers}</td>
                    <td className="numeral">{signed(production.hammers)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="colony__section" data-pane="construction">
            <h2>{t("colony.construction")}</h2>
            {colony.construction === null ? (
              <p className="colony__hint">{t("colony.noConstruction")}</p>
            ) : (
              <ConstructionProgress colony={colony} target={colony.construction} />
            )}
            <div className="projects">
              {buildableOptions(colony).map((kind) => {
                const cost = nextLevelCost(colony.buildings, kind);
                if (cost === null) return null;
                const nextLevel = buildingLevel(colony.buildings, kind) + 1;
                return (
                  <button
                    key={kind}
                    type="button"
                    className={`project${colony.construction === kind ? " project--chosen" : ""}`}
                    onClick={() => dispatch({ type: "setConstruction", building: colony.construction === kind ? null : kind })}
                  >
                    <span>{t(buildingNameKey(kind, nextLevel))}</span>
                    <span className="project__note">{buildingBenefit(t, kind, nextLevel)}</span>
                    <span className="numeral project__cost">
                      <Icon src={goodIcon("hammers")} size={12} /> {cost.hammers}
                      {cost.tools > 0 && (
                        <>
                          {" "}
                          <Icon src={goodIcon("tools")} size={12} /> {cost.tools}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
              {(colony.construction === "wagon" || canBuildWagon(game, colony.owner)) && (
                <button
                  type="button"
                  className={`project${colony.construction === "wagon" ? " project--chosen" : ""}`}
                  onClick={() => dispatch({ type: "setConstruction", building: colony.construction === "wagon" ? null : "wagon" })}
                >
                  <span>{t("colony.buildWagon")}</span>
                  <span className="project__note">{t("benefit.wagon")}</span>
                  <span className="numeral project__cost">
                    <Icon src={goodIcon("hammers")} size={12} /> {WAGON_HAMMERS}
                  </span>
                </button>
              )}
              {canBuildArtillery(colony) && (
                <button
                  type="button"
                  className={`project${colony.construction === "artillery" ? " project--chosen" : ""}`}
                  onClick={() => dispatch({ type: "setConstruction", building: colony.construction === "artillery" ? null : "artillery" })}
                >
                  <span>{t("colony.buildArtillery")}</span>
                  <span className="project__note">{t("benefit.artillery")}</span>
                  <span className="numeral project__cost">
                    <Icon src={goodIcon("hammers")} size={12} /> {ARTILLERY_HAMMERS} <Icon src={goodIcon("tools")} size={12} /> {ARTILLERY_TOOLS}
                  </span>
                </button>
              )}
            </div>
          </section>

          {ships.length > 0 && (
            <section className="colony__section" data-pane="storage">
              <h2>{t("colony.ships")}</h2>
              {ships.map((ship) => (
                <div key={ship.id} className="berth">
                  <div className="berth__head">
                    <Icon src={unitImage(ship.kind, nation, game.campaign)} size={32} />
                    <span className="berth__name">{t(unitNameKey(game.campaign, ship.kind))}</span>
                  </div>
                  <table className="ledger-table">
                    <tbody>
                      {GOODS.filter((good) => amountOf(colony.storage, good) > 0 || amountOf(ship.goods, good) > 0).map((good) => (
                        <tr key={good}>
                          <th scope="row">
                            <Icon src={goodIcon(good)} size={16} /> {t(GOOD_NAME_KEYS[good])}
                          </th>
                          <td className="numeral">{amountOf(ship.goods, good)}</td>
                          <td className="market__actions">
                            {amountOf(colony.storage, good) > 0 && (
                              <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "loadGoods", shipId: ship.id, good, amount: 100 })}>
                                {t("colony.load")}
                              </button>
                            )}
                            {amountOf(ship.goods, good) > 0 && (
                              <button
                                type="button"
                                className="ink-button ink-button--small"
                                onClick={() => dispatch({ type: "unloadGoods", shipId: ship.id, good, amount: amountOf(ship.goods, good) })}
                              >
                                {t("colony.unloadAll")}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </section>
          )}

          <section className="colony__section" data-pane="storage">
            <h2>{t("colony.dock")}</h2>
            {visitors.length === 0 && <p className="colony__hint">{t("colony.dockEmpty")}</p>}
            <ul className="dock">
              {visitors.map((unit) => (
                <li key={unit.id} className="dock__row">
                  {unitButton(unit)}
                  <span>{t(unitTitleKey(game.campaign, unit))}</span>
                  {unit.kind === "soldier" && (
                    <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "disarm", unitId: unit.id })}>
                      {t("colony.disarm")}
                    </button>
                  )}
                  {unit.kind === "colonist" && unit.origin === "free" && (
                    <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "ordain", unitId: unit.id })}>
                      {t("colony.ordain")}
                    </button>
                  )}
                  {unit.kind === "missionary" && (
                    <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "releaseMissionary", unitId: unit.id })}>
                      {t("colony.releaseMissionary")}
                    </button>
                  )}
                  {unit.kind === "colonist" && amountOf(colony.storage, "muskets") >= MUSKETS_PER_SOLDIER && (
                    <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "arm", unitId: unit.id })}>
                      {t("colony.arm", { muskets: MUSKETS_PER_SOLDIER })}
                    </button>
                  )}
                  {cargoOf(game, unit.id).map((cargo) => (
                    <span key={cargo.id} className="dock__cargo">
                      <Icon src={unitImage(cargo.kind, nation, game.campaign)} size={24} />
                      <button type="button" className="ink-button ink-button--small" onClick={() => dispatch({ type: "unload", unitId: cargo.id })}>
                        {t("action.unload")}
                      </button>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

const WORKSHOPS: readonly BuildingKind[] = ["townHall", "church", "schoolhouse", "carpenter", "blacksmith", "armory", "distillery", "tobacconist", "weaver", "furTrader"];

const ConstructionProgress = ({ colony, target }: { readonly colony: Colony; readonly target: ConstructionTarget }) => {
  const t = useTranslate();
  if (target === "wagon") {
    return (
      <div className="progress">
        <span className="progress__name">{t("unit.wagon")}</span>
        <span className="progress__bar" aria-hidden="true">
          <span className="progress__fill" style={{ width: `${Math.round(Math.min(1, colony.hammers / WAGON_HAMMERS) * 100)}%` }} />
        </span>
        <span className="numeral">{t("colony.hammersProgress", { hammers: Math.min(colony.hammers, WAGON_HAMMERS), cost: WAGON_HAMMERS })}</span>
      </div>
    );
  }
  if (target === "artillery") {
    return (
      <div className="progress">
        <span className="progress__name">{t("unit.artillery")}</span>
        <span className="progress__bar" aria-hidden="true">
          <span className="progress__fill" style={{ width: `${Math.round(Math.min(1, colony.hammers / ARTILLERY_HAMMERS) * 100)}%` }} />
        </span>
        <span className="numeral">
          {t("colony.hammersProgress", { hammers: Math.min(colony.hammers, ARTILLERY_HAMMERS), cost: ARTILLERY_HAMMERS })}{" "}
          {t("colony.toolsNeeded", { tools: ARTILLERY_TOOLS })}
        </span>
      </div>
    );
  }
  const building = target;
  const cost = nextLevelCost(colony.buildings, building);
  if (cost === null) return null;
  const level = buildingLevel(colony.buildings, building) + 1;
  const ratio = Math.min(1, colony.hammers / cost.hammers);
  return (
    <div className="progress">
      <span className="progress__name">{t(buildingNameKey(building, level))}</span>
      <span className="progress__bar" aria-hidden="true">
        <span className="progress__fill" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </span>
      <span className="numeral">
        {t("colony.hammersProgress", { hammers: Math.min(colony.hammers, cost.hammers), cost: cost.hammers })}
        {cost.tools > 0 && ` ${t("colony.toolsNeeded", { tools: cost.tools })}`}
      </span>
    </div>
  );
};
