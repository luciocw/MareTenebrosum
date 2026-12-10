import { starvingColonies, type AttackPlan, type BattleOrder, lockDefense, assaultPreview, colonyAssault, type BattleRecord, type DefenderPlacement, type PendingError, resolvePendingBattle, answerCrownRequest, type CrownError, humanPlayers, startEscort, type EscortError, resolveEvent, type EventError, type GameMode, type GamePace, ALLY_UPKEEP, formAlliance, giftAlly, buyColony, sellColony, swapColonies, type DealError, proposeTreaty, renounceTreaty, TREATY_RADIUS, treatyPartnerAt } from "@mare/engine";
import {
  startExploring,
  type ExploreError,
  type RoadRouteError,
  startRoadRoute,
  sailHome,
  type SailHomeError,
  pathTurns,
  answerRivalDemand,
  openEmbassy,
  sendGold,
  sellToRivalColony,
  buyLand,
  demandTribute,
  foundMission,
  giveGoods,
  hireGuide,
  clearRoute,
  setRoute,
  type RouteError,
  type RouteStop,
  purchaseRecruit,
  equipPioneer,
  startPioneerWork,
  type PioneerError,
  type PioneerWork,
  fortifyUnit,
  idleUnits,
  unfortifyUnit,
  type FortifyError,
  chooseFather,
  declareIndependence,
  negotiateAutonomy,
  organizeColony,
  petitionSelfRule,
  type ColonyFocus,
  type FatherId,
  type IndependenceError,
  attack,
  declareWar,
  isForeignOccupied,
  proposePeace,
  type CombatError,
  type CombatResult,
  type DiplomacyError,
  attackSettlement,
  buyFromSettlement,
  giveGift,
  isAdjacent,
  learnSkill,
  sellToSettlement,
  settlementAt,
  speakToChief,
  type NativeError,
  type NativeResult,
  answerTaxDemand,
  armColonist,
  assignWork,
  boardInEurope,
  boardShip,
  buyGoods,
  findPlayer,
  leaveShipInEurope,
  liftBoycott,
  loadGoods,
  purchaseUnit,
  sailToEurope,
  sailToNewWorld,
  sellGoods,
  unloadGoods,
  clearDestination,
  colonyAt,
  createGame,
  defaultTileGood,
  disarmSoldier,
  ordainMissionary,
  releaseMissionary,
  endTurn,
  findColony,
  findUnit,
  foundColony,
  isWaterAt,
  moveAlongPath,
  moveUnit,
  nextTileGood,
  nextUnitToMove,
  releaseWork,
  samePosition,
  setConstruction,
  skipUnit,
  terrainAt,
  tileGoods,
  UNIT_INFO,
  unitsAt,
  unloadUnit,
  type BuildingKind,
  type CargoError,
  type ColonyError,
  type EuropeError,
  type Good,
  type UnitKind,
  type GameEvent,
  type GameState,
  type MoveError,
  type NationId,
  type ConstructionTarget,
  type CampaignId,
  type Position
} from "@mare/engine";
import type { MessageKey } from "../i18n/ptBR.ts";
import {
  buildingNameKey,
  EUROPE_PORT_KEYS,
  FATHER_KEYS,
  RECRUIT_KEYS,
  GOOD_NAME_KEYS,
  EVENT_KEYS,
  TRIBE_NAME_KEYS,
  NATION_NAME_KEYS,
  SKILL_KEYS,
  unitNameKey
} from "../i18n/names.ts";

export interface JournalEntry {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
  /** Parâmetros que são, eles mesmos, textos a traduzir. */
  readonly keyParams?: Readonly<Record<string, MessageKey>>;
}

/** Pedido para a câmera ir até um ponto; `id` muda a cada pedido. */
export interface CameraFocus {
  readonly position: Position;
  readonly id: number;
}

export type ColonyTab = "lands" | "workshops" | "storage" | "construction";

export interface UiState {
  readonly game: GameState | null;
  readonly selectedUnitId: string | null;
  readonly journal: readonly JournalEntry[];
  readonly focus: CameraFocus | null;
  /** Colônia aberta na tela da colônia, ou null. */
  readonly openColonyId: string | null;
  /** Colono escolhido na tela da colônia, esperando um destino. */
  readonly colonyPickId: string | null;
  /** Aba com que a tela da colônia abre (as pendências do turno apontam a certa). */
  readonly colonyTab: ColonyTab;
  readonly europeOpen: boolean;
  /** Navio escolhido no cais europeu para comprar e vender. */
  readonly europeShipId: string | null;
  /** Aldeia nativa com o diálogo aberto. */
  readonly openSettlementId: string | null;
  /** Pedido de confirmação antes de atacar a aldeia. */
  readonly confirmAttack: boolean;
  readonly diplomacyOpen: boolean;
  readonly councilOpen: boolean;
  /** Pediu fim de turno com unidades ainda sem ordens: aguardando confirmação. */
  readonly confirmEndTurn: boolean;
  /** Modo de dois jogadores: a tela de passar o aparelho está à frente do mapa. */
  readonly handoff: boolean;
  /** Fundar aqui quebra um tratado de fronteira: espera a confirmação. */
  readonly confirmBreach: boolean;
  readonly keyboardHelpOpen: boolean;
  /** Folha "Mais ações" aberta (celular). */
  readonly actionSheetOpen: boolean;
  /** Destino mostrado no mapa, esperando o segundo toque para confirmar. */
  readonly pendingMove: Position | null;
  /** Estado antes do último movimento, para desfazer (só se nada novo foi revelado). */
  readonly undo: { readonly game: GameState; readonly unitId: string } | null;
  /** Tile aberto no cartão de informações (toque longo). */
  readonly inspect: Position | null;
  /** Rota sendo montada para um navio ou carroça. */
  readonly routeEditor: { readonly unitId: string; readonly stops: readonly RouteStop[] } | null;
  readonly confirmDeclare: boolean;
  /** O jogador já viu a tela de fim de partida e quis continuar no mapa. */
  readonly outcomeDismissed: boolean;
  /** Batalha sendo reproduzida na tela de batalha, ou null. */
  readonly battle: BattleRecord | null;
  /** A batalha foi resolvida automaticamente: a tela abre já no resultado. */
  readonly battleAtEnd: boolean;
  /** Ataque a colônia sendo planejado (soldado escolhido e alvo), ou null. */
  readonly assault: { readonly attackerId: string; readonly target: Position } | null;
  /** Batalha marcada sendo jogada ao vivo (id da colônia), ou null. */
  readonly live: string | null;
}

export type UiAction =
  | { readonly type: "newGame"; readonly nation: NationId; readonly seed: number; readonly campaign: CampaignId; readonly mode: GameMode; readonly secondNation: NationId | null; readonly pace?: GamePace }
  | { readonly type: "takeTurn" }
  | { readonly type: "loadGame"; readonly game: GameState }
  | { readonly type: "abandonGame" }
  | { readonly type: "select"; readonly unitId: string; readonly focus?: boolean }
  | { readonly type: "tapTile"; readonly position: Position }
  | { readonly type: "step"; readonly dx: number; readonly dy: number }
  | { readonly type: "nextUnit" }
  | { readonly type: "skipUnit" }
  | { readonly type: "cancelOrder" }
  | { readonly type: "endTurn" }
  | { readonly type: "requestEndTurn" }
  | { readonly type: "cancelEndTurn" }
  | { readonly type: "toggleFortify" }
  | { readonly type: "openActions" }
  | { readonly type: "explore" }
  | { readonly type: "sailHome" }
  | { readonly type: "holdTile"; readonly position: Position }
  | { readonly type: "closeInspect" }
  | { readonly type: "closeBattle" }
  | { readonly type: "launchAssault"; readonly attackerIds: readonly string[]; readonly colonyId: string; readonly plan: readonly AttackPlan[] | null; readonly live: boolean }
  | { readonly type: "fightBattle"; readonly colonyId: string; readonly defense: readonly DefenderPlacement[] }
  | { readonly type: "playBattle"; readonly colonyId: string }
  | { readonly type: "finishBattle"; readonly colonyId: string; readonly orders: readonly BattleOrder[] }
  | { readonly type: "cancelAssault" }
  | { readonly type: "defendBattle"; readonly colonyId: string; readonly defense: readonly DefenderPlacement[] | null }
  | { readonly type: "dragMove"; readonly position: Position }
  | { readonly type: "undoMove" }
  | { readonly type: "closeActions" }
  | { readonly type: "openEmbassy"; readonly rivalId: string }
  | { readonly type: "proposeTreaty"; readonly rivalId: string }
  | { readonly type: "resolveEvent"; readonly choice: number }
  | { readonly type: "answerCrown"; readonly accept: boolean }
  | { readonly type: "escort"; readonly targetId: string }
  | { readonly type: "sellColony"; readonly colonyId: string; readonly rivalId: string }
  | { readonly type: "buyColony"; readonly colonyId: string }
  | { readonly type: "swapColonies"; readonly mineId: string; readonly theirsId: string }
  | { readonly type: "renounceTreaty"; readonly rivalId: string }
  | { readonly type: "sendGold"; readonly rivalId: string; readonly gold: number }
  | { readonly type: "answerRivalDemand"; readonly accept: boolean }
  | { readonly type: "sellToRival"; readonly colonyId: string; readonly good: Good }
  | { readonly type: "openRouteEditor" }
  | { readonly type: "closeRouteEditor" }
  | { readonly type: "addRouteStop"; readonly target: string }
  | { readonly type: "removeRouteStop"; readonly index: number }
  | { readonly type: "toggleRouteLoad"; readonly index: number; readonly good: Good }
  | { readonly type: "startRoute" }
  | { readonly type: "stopRoute" }
  | { readonly type: "hireRecruit"; readonly slot: number }
  | { readonly type: "equipPioneer" }
  | { readonly type: "pioneerWork"; readonly work: PioneerWork }
  | { readonly type: "setTileGood"; readonly good: Good }
  | { readonly type: "openKeyboardHelp" }
  | { readonly type: "closeKeyboardHelp" }
  | { readonly type: "foundColony" }
  | { readonly type: "unload"; readonly unitId: string }
  | { readonly type: "board"; readonly unitId: string; readonly shipId: string }
  | { readonly type: "openColony"; readonly colonyId: string; readonly tab?: ColonyTab }
  | { readonly type: "openSelectedColony" }
  | { readonly type: "roadRoute"; readonly colonyId: string }
  | { readonly type: "closeColony" }
  | { readonly type: "pickColonist"; readonly unitId: string | null }
  | { readonly type: "workTile"; readonly position: Position }
  | { readonly type: "workBuilding"; readonly building: BuildingKind }
  | { readonly type: "releaseWork"; readonly unitId: string }
  | { readonly type: "arm"; readonly unitId: string }
  | { readonly type: "disarm"; readonly unitId: string }
  | { readonly type: "ordain"; readonly unitId: string }
  | { readonly type: "releaseMissionary"; readonly unitId: string }
  | { readonly type: "setConstruction"; readonly building: ConstructionTarget | null }
  | { readonly type: "loadGoods"; readonly shipId: string; readonly good: Good; readonly amount: number }
  | { readonly type: "unloadGoods"; readonly shipId: string; readonly good: Good; readonly amount: number }
  | { readonly type: "sailToEurope" }
  | { readonly type: "openEurope"; readonly shipId?: string }
  | { readonly type: "closeEurope" }
  | { readonly type: "chooseEuropeShip"; readonly shipId: string }
  | { readonly type: "sell"; readonly good: Good; readonly amount: number }
  | { readonly type: "buy"; readonly good: Good; readonly amount: number }
  | { readonly type: "sailToNewWorld"; readonly shipId: string }
  | { readonly type: "purchase"; readonly kind: UnitKind }
  | { readonly type: "boardInEurope"; readonly unitId: string; readonly shipId: string }
  | { readonly type: "leaveShipInEurope"; readonly unitId: string }
  | { readonly type: "answerTax"; readonly accept: boolean }
  | { readonly type: "liftBoycott"; readonly good: Good }
  | { readonly type: "closeSettlement" }
  | { readonly type: "speakToChief" }
  | { readonly type: "learnSkill" }
  | { readonly type: "giveGift" }
  | { readonly type: "requestAttack" }
  | { readonly type: "attackSettlement" }
  | { readonly type: "sellToSettlement"; readonly good: Good }
  | { readonly type: "buyFromSettlement" }
  | { readonly type: "foundMission" }
  | { readonly type: "buyLand" }
  | { readonly type: "giveGoods"; readonly good: Good }
  | { readonly type: "hireGuide" }
  | { readonly type: "formAlliance" }
  | { readonly type: "giftAlly"; readonly settlementId: string }
  | { readonly type: "demandTribute" }
  | { readonly type: "openDiplomacy" }
  | { readonly type: "closeDiplomacy" }
  | { readonly type: "showOnMap"; readonly position: Position }
  | { readonly type: "declareWar"; readonly rivalId: string }
  | { readonly type: "proposePeace"; readonly rivalId: string }
  | { readonly type: "openCouncil" }
  | { readonly type: "closeCouncil" }
  | { readonly type: "chooseFather"; readonly father: FatherId }
  | { readonly type: "requestDeclare" }
  | { readonly type: "declareIndependence" }
  | { readonly type: "negotiateAutonomy" }
  | { readonly type: "petitionSelfRule" }
  | { readonly type: "organizeColony"; readonly colonyId: string; readonly focus: ColonyFocus }
  | { readonly type: "dismissOutcome" };

export const initialUiState: UiState = {
  game: null,
  selectedUnitId: null,
  journal: [],
  focus: null,
  openColonyId: null,
  colonyPickId: null,
  colonyTab: "lands",
  europeOpen: false,
  europeShipId: null,
  openSettlementId: null,
  confirmAttack: false,
  diplomacyOpen: false,
  councilOpen: false,
  confirmEndTurn: false,
  handoff: false,
  confirmBreach: false,
  keyboardHelpOpen: false,
  actionSheetOpen: false,
  pendingMove: null,
  undo: null,
  inspect: null,
  routeEditor: null,
  confirmDeclare: false,
  outcomeDismissed: false,
  battle: null,
  battleAtEnd: false,
  assault: null,
  live: null
};

type ActionError =
  | CrownError
  | EscortError
  | EventError
  | DealError
  | MoveError
  | ColonyError
  | CargoError
  | EuropeError
  | NativeError
  | CombatError
  | IndependenceError
  | FortifyError
  | PioneerError
  | RouteError
  | SailHomeError
  | ExploreError
  | RoadRouteError
  | PendingError
  | Exclude<DiplomacyError, "refused">;

const nationKeyOf = (game: GameState, playerId: string) => NATION_NAME_KEYS[findPlayer(game, playerId)?.nation ?? "portugal"];

const journalForError = (error: ActionError): JournalEntry[] => [{ key: `journal.${error}` }];

const focusOn = (state: UiState, position: Position): CameraFocus => ({ position, id: (state.focus?.id ?? 0) + 1 });

/** Linha do diário para uma batalha naval, do ponto de vista do jogador. */
const navalEntry = (
  won: boolean,
  sunk: boolean,
  plunder: number,
  keyParams: Readonly<Record<string, MessageKey>>,
  defending = false
): JournalEntry => {
  if (won) return { key: defending ? "journal.navalRepelled" : sunk ? "journal.navalSank" : "journal.navalDamaged", params: { plunder }, keyParams };
  return { key: sunk ? "journal.navalLostSunk" : "journal.navalLostDamaged", params: { plunder }, keyParams };
};

/** O que a unidade achou num rumor. */
const rumorEntry = (outcome: Extract<GameEvent, { kind: "rumorExplored" }>["outcome"], amount: number): JournalEntry => {
  switch (outcome) {
    case "gold":
      return { key: "journal.rumor.gold", params: { gold: amount } };
    case "ruins":
      return { key: "journal.rumor.ruins", params: { gold: amount } };
    case "colonist":
      return { key: "journal.rumor.colonist" };
    case "map":
      return { key: "journal.rumor.map" };
    case "ambush":
      return { key: "journal.rumor.ambush" };
    case "ambushRepelled":
      return { key: "journal.rumor.ambushRepelled" };
    default:
      return { key: "journal.rumor.nothing" };
  }
};

/** Traduz um evento do motor numa linha do diário de bordo. */
const journalForEvent = (game: GameState, event: GameEvent): JournalEntry => {
  if (event.kind === "fatherJoined") return { key: "journal.fatherJoined", keyParams: { father: FATHER_KEYS[event.father].name } };
  if (event.kind === "explorationDone") {
    const unit = findUnit(game, event.unitId);
    return { key: "journal.explorationDone", keyParams: { unit: unitNameKey(game.campaign, unit?.kind ?? "scout") } };
  }
  if (event.kind === "roadRouteDone") return { key: "journal.roadRouteDone" };
  if (event.kind === "roadRouteStopped") return { key: event.reason === "no-tools" ? "journal.roadRouteNoTools" : "journal.roadRouteNoPath" };
  if (event.kind === "rumorExplored") return rumorEntry(event.outcome, event.amount);
  if (event.kind === "crownRequestDone") {
    return event.gold > 0 ? { key: "journal.crownDoneGold", params: { gold: event.gold } } : { key: "journal.crownDoneTax", params: { tax: event.tax } };
  }
  if (event.kind === "crownRequestFailed") return { key: "journal.crownFailed", params: { tax: event.tax } };
  if (event.kind === "taught") {
    const colony = findColony(game, event.colonyId)?.name ?? "";
    if (event.change === "skill" && event.good !== null) return { key: "journal.taughtSkill", params: { colony }, keyParams: { good: GOOD_NAME_KEYS[event.good] } };
    return { key: event.change === "freed" ? "journal.taughtFreed" : "journal.taughtPardoned", params: { colony } };
  }
  if (event.kind === "rivalDemand") return { key: "journal.rivalDemand", params: { gold: event.gold }, keyParams: { nation: nationKeyOf(game, event.from) } };
  if (event.kind === "convertJoined") return { key: "journal.convertJoined" };
  if (event.kind === "peopleStance") return { key: `journal.people.${event.stance}`, keyParams: { tribe: TRIBE_NAME_KEYS[event.tribe] } };
  if (event.kind === "villageFounded") return { key: "journal.villageFounded", keyParams: { tribe: TRIBE_NAME_KEYS[event.tribe] } };
  if (event.kind === "allyGiftDue" || event.kind === "allianceEnded" || event.kind === "allyRaid") {
    const tribe = game.settlements.find((s) => s.id === event.settlementId)?.tribe ?? "tupi";
    const keyParams = { tribe: TRIBE_NAME_KEYS[tribe] };
    if (event.kind === "allyGiftDue") return { key: "journal.allyGiftDue", params: { gold: ALLY_UPKEEP }, keyParams };
    if (event.kind === "allianceEnded") return { key: "journal.allianceEnded", keyParams };
    const colony = findColony(game, event.colonyId)?.name ?? "";
    if (event.good === null) return { key: "journal.allyRaidRepelled", params: { colony }, keyParams };
    return { key: "journal.allyRaid", params: { colony, amount: event.amount }, keyParams: { ...keyParams, good: GOOD_NAME_KEYS[event.good] } };
  }
  if (event.kind === "immigrantArrived") return { key: "journal.immigrantArrived", keyParams: { recruit: RECRUIT_KEYS[event.profile].name } };
  if (event.kind === "improvementDone") {
    if (event.lumber > 0) return { key: "journal.improvementDone.clearLumber", params: { lumber: event.lumber } };
    return { key: `journal.improvementDone.${event.work}` };
  }
  if (event.kind === "skillLearned") return { key: "journal.skillLearned", keyParams: { good: GOOD_NAME_KEYS[event.good] } };
  if (event.kind === "promoted") return { key: event.origin === "free" ? "journal.freed" : "journal.pardoned" };
  if (event.kind === "unitBuilt" && event.unit === "artillery") {
    return { key: "journal.artilleryBuilt", params: { colony: findColony(game, event.colonyId)?.name ?? "" } };
  }
  if (event.kind === "unitBuilt") return { key: "journal.unitBuilt", params: { colony: findColony(game, event.colonyId)?.name ?? "" } };
  if (event.kind === "royalLanding") return { key: "journal.royalLanding", params: { count: event.count } };
  if (event.kind === "battleLooming") {
    return event.defender === game.currentPlayerId
      ? { key: "journal.battleLooming", params: { colony: findColony(game, event.colonyId)?.name ?? "" }, keyParams: { nation: nationKeyOf(game, event.attacker) } }
      : { key: "journal.battleScheduled", params: { colony: findColony(game, event.colonyId)?.name ?? "" } };
  }
  if (event.kind === "warDeclared") {
    return { key: "journal.warDeclared", keyParams: { nation: nationKeyOf(game, event.by), target: nationKeyOf(game, event.against) } };
  }
  if (event.kind === "peaceSigned") return { key: "journal.peaceSigned", keyParams: { nation: nationKeyOf(game, event.with) } };
  if (event.kind === "navalBattle") {
    const human = game.currentPlayerId;
    const keyParams = { nation: nationKeyOf(game, event.attacker === human ? event.defender : event.attacker) };
    if (event.attacker === human) return navalEntry(event.attackerWon, event.sunk, event.plunder, keyParams);
    // Corsário inimigo: só sabemos de onde veio se ele foi reconhecido.
    if (event.privateer) {
      const key = event.attackerWon
        ? event.exposed
          ? "journal.pirateLostExposed"
          : "journal.pirateLost"
        : event.exposed
          ? "journal.pirateWonExposed"
          : "journal.pirateWon";
      return { key, params: { plunder: event.plunder }, keyParams };
    }
    // Atacados por eles: perder é ter o navio afundado ou avariado.
    return navalEntry(!event.attackerWon, event.sunk, event.plunder, keyParams, true);
  }
  if (event.kind === "attacked") {
    const human = game.currentPlayerId;
    const rival = event.attacker === human ? event.defender : event.attacker;
    const colony = event.colonyId === null ? "" : findColony(game, event.colonyId)?.name ?? "";
    const keyParams = { nation: nationKeyOf(game, rival) };
    if (event.captured) {
      return event.attacker === human
        ? { key: "journal.colonyConquered", params: { colony } }
        : { key: "journal.colonyCaptured", params: { colony }, keyParams };
    }
    if (event.attacker === human) return { key: event.attackerWon ? "journal.attackWon" : "journal.attackLost", keyParams };
    return { key: event.attackerWon ? "journal.defenseLost" : "journal.defenseWon", keyParams };
  }
  if (event.kind === "colonyRaided") {
    const name = findColony(game, event.colonyId)?.name ?? "";
    if (event.good === null) return { key: "journal.colonyRaidedEmpty", params: { colony: name } };
    return { key: "journal.colonyRaided", params: { colony: name, amount: event.amount }, keyParams: { good: GOOD_NAME_KEYS[event.good] } };
  }
  if (event.kind === "raidRepelled") {
    return { key: "journal.raidRepelled", params: { colony: findColony(game, event.colonyId)?.name ?? "" } };
  }
  if (event.kind === "shipReachedEurope" || event.kind === "shipReachedNewWorld") {
    const ship = findUnit(game, event.unitId);
    const nation = findPlayer(game, game.currentPlayerId)?.nation ?? "portugal";
    return {
      key: event.kind === "shipReachedEurope" ? "journal.shipReachedEurope" : "journal.shipReachedNewWorld",
      keyParams: { ship: unitNameKey(game.campaign, ship?.kind ?? "caravel"), port: EUROPE_PORT_KEYS[nation] }
    };
  }
  if (event.kind === "weather") return { key: `weather.${event.weather}.journal` };
  const colony = findColony(game, event.colonyId)?.name ?? "";
  switch (event.kind) {
    case "colonyFounded":
      return { key: "journal.colonyFounded", params: { colony } };
    case "colonyGrew":
      return { key: "journal.colonyGrew", params: { colony } };
    case "colonyWants":
      return { key: "journal.colonyWants", params: { colony, demand: event.demand } };
    case "colonyContent":
      return { key: "journal.colonyContent", params: { colony } };
    case "colonistStarved":
      return { key: "journal.colonistStarved", params: { colony } };
    case "buildingCompleted":
      return { key: "journal.buildingCompleted", params: { colony }, keyParams: { building: buildingNameKey(event.building, event.level) } };
    case "constructionNeedsTools":
      return { key: "journal.constructionNeedsTools", params: { colony, tools: event.tools } };
    case "goodsSpoiled":
      return { key: "journal.goodsSpoiled", params: { colony, amount: event.amount }, keyParams: { good: GOOD_NAME_KEYS[event.good] } };
  }
};

/** Seleciona a próxima unidade esperando ordens e leva a câmera até ela. */
const selectNext = (state: UiState, game: GameState, afterId: string | null): UiState => {
  const next = nextUnitToMove(game, afterId);
  if (next === null) {
    return { ...state, game, selectedUnitId: null, journal: [...state.journal, { key: "journal.allDone" }] };
  }
  return { ...state, game, selectedUnitId: next.id, focus: focusOn(state, next.position) };
};

/** Depois de agir, passa para a próxima unidade se esta já terminou. */
const afterAction = (state: UiState, game: GameState, unitId: string): UiState => {
  const unit = findUnit(game, unitId);
  const finished = unit === null || unit.movesLeft === 0 || unit.destination !== null || unit.work !== null;
  if (!finished) return { ...state, game, journal: [] };
  return selectNext({ ...state, journal: [] }, game, unitId);
};

/** Resultado de uma interação com a aldeia vira linha no diário. */
const journalForOutcome = (result: Extract<NativeResult, { ok: true }>): JournalEntry => {
  const outcome = result.outcome;
  switch (outcome.kind) {
    case "gift":
      return { key: "journal.native.gift", params: { gold: outcome.gold } };
    case "tales":
      return { key: "journal.native.tales" };
    case "welcome":
      return { key: "journal.native.welcome" };
    case "learned":
      return { key: "journal.native.learned", keyParams: { skill: SKILL_KEYS[outcome.skill] } };
    case "victory":
      return { key: "journal.native.victory", params: { gold: outcome.gold } };
    case "defeat":
      return { key: "journal.native.defeat" };
    case "sold":
      return { key: "journal.native.sold", params: { amount: outcome.amount, gold: outcome.gold }, keyParams: { good: GOOD_NAME_KEYS[outcome.good] } };
    case "bought":
      return { key: "journal.native.bought", params: { amount: outcome.amount, gold: outcome.gold }, keyParams: { good: GOOD_NAME_KEYS[outcome.good] } };
    case "giftGiven":
      return { key: "journal.native.giftGiven" };
    case "missionFounded":
      return { key: "journal.native.mission" };
    case "landBought":
      return { key: "journal.native.land", params: { gold: outcome.gold } };
    case "goodsGiven":
      return {
        key: outcome.wanted ? "journal.native.goodsWanted" : "journal.native.goodsGiven",
        params: { amount: outcome.amount },
        keyParams: { good: GOOD_NAME_KEYS[outcome.good] }
      };
    case "guideHired":
      return { key: "journal.native.guide", params: { gold: outcome.gold } };
    case "tribute":
      return { key: "journal.native.tribute", params: { gold: outcome.gold } };
    case "tributeRefused":
      return { key: "journal.native.tributeRefused" };
    case "allianceFormed":
      return { key: "journal.native.alliance", params: { gold: outcome.gold } };
    case "allyGifted":
      return { key: "journal.native.allyGifted", params: { gold: outcome.gold } };
  }
};

const nativeAction = (state: UiState, result: NativeResult, closeAfter = false): UiState => {
  if (!result.ok) return { ...state, journal: journalForError(result.error), confirmAttack: false };
  const stillThere = state.openSettlementId !== null && result.state.settlements.some((s) => s.id === state.openSettlementId);
  return {
    ...state,
    game: result.state,
    journal: [journalForOutcome(result)],
    confirmAttack: false,
    openSettlementId: closeAfter || !stillThere ? null : state.openSettlementId
  };
};

const tapTile = (state: UiState, game: GameState, position: Position): UiState => {
  const selected = state.selectedUnitId === null ? null : findUnit(game, state.selectedUnitId);

  // Aldeia nativa: aproxima a unidade selecionada e abre o diálogo.
  const settlement = settlementAt(game, position);
  if (settlement !== null) {
    const open = { ...state, openSettlementId: settlement.id, confirmAttack: false, journal: [] };
    if (selected === null || selected.carriedBy !== null || isAdjacent(selected.position, position)) return open;
    // Ordem manual tira a unidade da rota automática.
  const result = moveAlongPath(clearRoute(game, selected.id), selected.id, position);
    if (!result.ok) return { ...open, journal: journalForError(result.error) };
    return { ...open, game: result.state };
  }
  const colony = colonyAt(game, position);
  const ownColony = colony !== null && colony.owner === game.currentPlayerId ? colony : null;

  // Tile de outra nação ao lado do soldado selecionado: ataque (se em guerra).
  if (selected !== null && isAdjacent(selected.position, position) && isForeignOccupied(game, selected.owner, position)) {
    // Ataque grande a uma colônia: abre o planejamento (tropas, entradas e ondas).
    if (assaultPreview(game, selected.id, position) !== null) return { ...state, assault: { attackerId: selected.id, target: position }, journal: [] };
    const result: CombatResult = attack(game, selected.id, position);
    if (!result.ok) return { ...state, journal: journalForError(result.error === "cannot-attack" ? "occupied" : result.error) };
    const outcome = result.outcome;
    const keyParams = { nation: nationKeyOf(game, outcome.defenderOwner) };
    if (outcome.kind === "pending") {
      return { ...afterAction(state, result.state, selected.id), journal: [{ key: "journal.battleScheduled", params: { colony: findColony(game, outcome.colonyId)?.name ?? "" } }] };
    }
    if (outcome.naval?.privateer === true) {
      const fight = navalEntry(outcome.kind === "won", outcome.naval.sunk, outcome.naval.plunder, keyParams);
      const rumor: JournalEntry = outcome.naval.exposed
        ? { key: "journal.privateerExposed", keyParams }
        : { key: "journal.privateerHidden" };
      return { ...afterAction(state, result.state, selected.id), journal: [fight, rumor] };
    }
    const entry: JournalEntry =
      outcome.naval !== undefined
        ? navalEntry(outcome.kind === "won", outcome.naval.sunk, outcome.naval.plunder, keyParams)
        : outcome.kind === "won" && outcome.captured !== null
        ? { key: "journal.colonyConquered", params: { colony: findColony(result.state, outcome.captured)?.name ?? "" } }
        : { key: outcome.kind === "won" ? "journal.attackWon" : "journal.attackLost", keyParams };
    return { ...afterAction(state, result.state, selected.id), journal: [entry], battle: outcome.battle ?? null };
  }

  // Colônia própria: abre a tela se não há unidade a caminho dela.
  if (ownColony !== null && (selected === null || samePosition(selected.position, position))) {
    return { ...state, openColonyId: ownColony.id, colonyPickId: null, colonyTab: "lands", journal: [] };
  }

  // Tocar na própria unidade selecionada: nada a fazer.
  if (selected !== null && samePosition(selected.position, position) && selected.carriedBy === null) return state;

  const mine = unitsAt(game, position).filter(
    (unit) => unit.owner === game.currentPlayerId && unit.carriedBy === null && unit.work === null
  );
  // Unidade de terra tocando um navio na água = embarcar; caso contrário, tocar
  // numa unidade própria a seleciona.
  const wantsToBoard = selected !== null && UNIT_INFO[selected.kind].domain === "land" && isWaterAt(game.map, position);
  const firstMine = mine[0];
  if (firstMine !== undefined && !wantsToBoard && ownColony === null) {
    return { ...state, selectedUnitId: firstMine.id, journal: [] };
  }

  if (selected === null) return state;
  // Destino distante: o primeiro toque mostra o caminho; o segundo confirma.
  const confirmed = state.pendingMove !== null && samePosition(state.pendingMove, position);
  if (!isAdjacent(selected.position, position) && !confirmed) {
    const turns = pathTurns(game, selected.id, position);
    if (turns === null) return { ...state, pendingMove: null, journal: journalForError("no-path") };
    return { ...state, pendingMove: position, journal: [{ key: "journal.confirmMove", params: { turns } }] };
  }
  // Ordem manual tira a unidade da rota automática.
  const result = moveAlongPath(clearRoute(game, selected.id), selected.id, position);
  if (!result.ok) return { ...state, pendingMove: null, journal: journalForError(result.error) };
  // Achou algo num rumor: mostra no diário (e não dá para desfazer).
  if (result.discovery?.kind === "rumorExplored") {
    return { ...afterAction(state, result.state, selected.id), pendingMove: null, journal: [rumorEntry(result.discovery.outcome, result.discovery.amount)] };
  }
  return withUndo({ ...afterAction(state, result.state, selected.id), pendingMove: null }, game, result.state, selected.id);
};

/** Quantas casas o jogador já explorou: se mudar, o movimento revelou algo e não pode ser desfeito. */
const exploredCount = (game: GameState): number =>
  game.players.find((p) => p.id === game.currentPlayerId)?.explored.reduce((sum, seen) => sum + seen, 0) ?? 0;

/** Guarda o estado anterior para "desfazer", se o movimento não revelou nada novo. */
const withUndo = (state: UiState, before: GameState, after: GameState, unitId: string): UiState =>
  exploredCount(before) === exploredCount(after) ? { ...state, undo: { game: before, unitId } } : { ...state, undo: null };

/** Aplica uma ação da tela da colônia; erro vira linha no diário. */
const colonyAction = (
  state: UiState,
  result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: ActionError },
  keepPick = false
): UiState => {
  if (!result.ok) return { ...state, journal: journalForError(result.error) };
  return { ...state, game: result.state, journal: [], colonyPickId: keepPick ? state.colonyPickId : null };
};

export const uiReducer = (state: UiState, action: UiAction): UiState => {
  const next = reduce(state, action);
  // O destino pendente só vale para o próximo toque.
  const pending = action.type === "tapTile" ? next.pendingMove : null;
  // "Desfazer" vale só logo depois de um movimento; qualquer outra mudança no jogo o descarta.
  const moving = action.type === "tapTile" || action.type === "step" || action.type === "dragMove";
  const undo = moving || next.game === state.game ? next.undo : null;
  if (pending === next.pendingMove && undo === next.undo) return next;
  return { ...next, pendingMove: pending, undo };
};

const reduce = (state: UiState, action: UiAction): UiState => {
  // Qualquer outra ação desfaz o aviso de fim de turno: a confirmação vale só logo em seguida.
  if (state.confirmBreach && action.type !== "foundColony") return reduce({ ...state, confirmBreach: false }, action);
  if (state.confirmEndTurn && action.type !== "requestEndTurn" && action.type !== "endTurn") {
    return reduce({ ...state, confirmEndTurn: false }, action);
  }
  if (action.type === "newGame") {
    const game = createGame({
      seed: action.seed,
      nation: action.nation,
      campaign: action.campaign,
      mode: action.mode,
      pace: action.pace ?? "normal",
      ...(action.secondNation === null ? {} : { secondNation: action.secondNation })
    });
    const first = nextUnitToMove(game, null);
    return {
      ...initialUiState,
      game,
      selectedUnitId: first?.id ?? null,
      journal: [{ key: "journal.welcome" }],
      focus: first === null ? null : focusOn(state, first.position)
    };
  }

  if (action.type === "loadGame") {
    return selectNext({ ...initialUiState }, action.game, null);
  }

  if (action.type === "abandonGame") return initialUiState;

  const game = state.game;
  if (game === null) return state;

  switch (action.type) {
    case "select": {
      const unit = findUnit(game, action.unitId);
      if (unit === null) return state;
      return { ...state, selectedUnitId: unit.id, journal: [], focus: action.focus === true ? focusOn(state, unit.position) : state.focus };
    }

    case "tapTile":
      return tapTile(state, game, action.position);

    case "step": {
      if (state.selectedUnitId === null || state.openColonyId !== null) return state;
      const unit = findUnit(game, state.selectedUnitId);
      if (unit === null) return state;
      const target = { x: unit.position.x + action.dx, y: unit.position.y + action.dy };
      const result = moveUnit(clearRoute(game, unit.id), unit.id, target);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return withUndo(afterAction({ ...state, focus: focusOn(state, target) }, result.state, unit.id), game, result.state, unit.id);
    }

    case "nextUnit":
      return selectNext({ ...state, journal: [] }, game, state.selectedUnitId);

    case "skipUnit": {
      if (state.selectedUnitId === null) return state;
      return selectNext({ ...state, journal: [], confirmEndTurn: false }, skipUnit(game, state.selectedUnitId), state.selectedUnitId);
    }

    case "cancelOrder": {
      if (state.selectedUnitId === null) return state;
      return { ...state, game: clearRoute(clearDestination(game, state.selectedUnitId), state.selectedUnitId) };
    }

    case "requestEndTurn": {
      // Primeiro pedido com unidades paradas: avisa. O segundo (ou "Encerrar mesmo assim") encerra.
      if (state.confirmEndTurn || (idleUnits(game).length === 0 && starvingColonies(game, game.currentPlayerId).length === 0)) {
        return uiReducer(state, { type: "endTurn" });
      }
      const first = nextUnitToMove(game, null);
      return {
        ...state,
        confirmEndTurn: true,
        selectedUnitId: first?.id ?? state.selectedUnitId,
        focus: first === null ? state.focus : focusOn(state, first.position)
      };
    }

    case "cancelEndTurn":
      return { ...state, confirmEndTurn: false };

    case "setTileGood": {
      if (state.colonyPickId === null || state.openColonyId === null) return state;
      const picked = findUnit(game, state.colonyPickId);
      const job = picked?.work?.job;
      if (job === undefined || job.kind !== "tile") return state;
      return colonyAction(
        state,
        assignWork(game, state.colonyPickId, state.openColonyId, { kind: "tile", position: job.position, good: action.good }),
        true
      );
    }

    case "equipPioneer": {
      if (state.selectedUnitId === null) return state;
      const result = equipPioneer(game, state.selectedUnitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, journal: [{ key: "journal.equipped" }] };
    }

    case "pioneerWork": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const result = startPioneerWork(game, unitId, action.work);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: `journal.work.${action.work}` }] };
    }

    case "openRouteEditor": {
      if (state.selectedUnitId === null) return state;
      const unit = findUnit(game, state.selectedUnitId);
      if (unit === null || UNIT_INFO[unit.kind].cargoSlots === 0) return state;
      return { ...state, routeEditor: { unitId: unit.id, stops: unit.route?.stops ?? [] } };
    }

    case "closeRouteEditor":
      return { ...state, routeEditor: null };

    case "addRouteStop": {
      if (state.routeEditor === null) return state;
      return { ...state, routeEditor: { ...state.routeEditor, stops: [...state.routeEditor.stops, { target: action.target, load: [] }] } };
    }

    case "removeRouteStop": {
      if (state.routeEditor === null) return state;
      return { ...state, routeEditor: { ...state.routeEditor, stops: state.routeEditor.stops.filter((_, i) => i !== action.index) } };
    }

    case "toggleRouteLoad": {
      if (state.routeEditor === null) return state;
      const stops = state.routeEditor.stops.map((stop, i) => {
        if (i !== action.index) return stop;
        const load = stop.load.includes(action.good) ? stop.load.filter((g) => g !== action.good) : [...stop.load, action.good];
        return { ...stop, load };
      });
      return { ...state, routeEditor: { ...state.routeEditor, stops } };
    }

    case "startRoute": {
      if (state.routeEditor === null) return state;
      const unitId = state.routeEditor.unitId;
      const result = setRoute(game, unitId, state.routeEditor.stops);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...selectNext({ ...state, routeEditor: null, journal: [] }, result.state, unitId), journal: [{ key: "journal.routeStarted" }] };
    }

    case "stopRoute": {
      if (state.selectedUnitId === null) return state;
      return { ...state, game: clearRoute(game, state.selectedUnitId), routeEditor: null, journal: [{ key: "journal.routeStopped" }] };
    }

    case "dragMove":
      // Arrastar a unidade até o destino é deliberado: move sem pedir o segundo toque.
      return tapTile({ ...state, pendingMove: action.position }, game, action.position);

    case "undoMove": {
      if (state.undo === null) return state;
      const restored = state.undo.game;
      const unit = findUnit(restored, state.undo.unitId);
      return {
        ...state,
        game: restored,
        undo: null,
        selectedUnitId: state.undo.unitId,
        focus: unit === null ? state.focus : focusOn(state, unit.position),
        journal: [{ key: "journal.moveUndone" }]
      };
    }

    case "holdTile": {
      // Segurar sobre uma unidade própria: seleciona e abre as ordens dela.
      const own = unitsAt(game, action.position).find(
        (u) => u.owner === game.currentPlayerId && u.carriedBy === null && u.work === null && u.europe === null
      );
      if (own !== undefined) return { ...state, selectedUnitId: own.id, actionSheetOpen: true, inspect: null, journal: [] };
      return { ...state, inspect: action.position };
    }

    case "closeInspect":
      return { ...state, inspect: null };

    case "roadRoute": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const result = startRoadRoute(game, unitId, action.colonyId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const colony = findColony(game, action.colonyId)?.name ?? "";
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: "journal.roadRouteStarted", params: { colony } }] };
    }

    case "explore": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      // O atalho de teclado segue a mesma regra do botão: com gente a bordo, primeiro desembarque.
      if (game.units.some((u) => u.carriedBy === unitId)) return { ...state, journal: [{ key: "journal.exploreWithPassengers" }] };
      const result = startExploring(game, unitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const found = result.discovery?.kind === "rumorExplored" ? [rumorEntry(result.discovery.outcome, result.discovery.amount)] : [];
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: "journal.exploring" }, ...found] };
    }

    case "sailHome": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const result = sailHome(game, unitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const nation = findPlayer(game, game.currentPlayerId)?.nation ?? "portugal";
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: "journal.sailingHome", keyParams: { port: EUROPE_PORT_KEYS[nation] } }] };
    }

    case "openActions":
      return { ...state, actionSheetOpen: true };

    case "closeActions":
      return { ...state, actionSheetOpen: false };

    case "toggleFortify": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const unit = findUnit(game, unitId);
      if (unit === null) return state;
      if (unit.fortified) {
        const released = unfortifyUnit(game, unitId);
        if (!released.ok) return { ...state, journal: journalForError(released.error) };
        return { ...state, game: released.state, journal: [{ key: "journal.unfortified" }] };
      }
      const result = fortifyUnit(game, unitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: "journal.fortified" }] };
    }

    case "openKeyboardHelp":
      return { ...state, keyboardHelpOpen: true };

    case "closeKeyboardHelp":
      return { ...state, keyboardHelpOpen: false };

    case "takeTurn":
      return { ...state, handoff: false };

    case "endTurn": {
      const next = endTurn(game);
      const selected = selectNext(
        { ...state, journal: [], openColonyId: null, colonyPickId: null, europeOpen: false, openSettlementId: null, confirmAttack: false, confirmEndTurn: false },
        next,
        null
      );
      const reports = next.reports.map((event) => journalForEvent(next, event));
      // Dois jogadores: antes de mostrar o mapa, a tela pede para passar o aparelho.
      const handoff = humanPlayers(next).length > 1;
      return { ...selected, handoff, undo: null, journal: [{ key: "journal.turnBegins", params: { year: next.year } }, ...reports, ...selected.journal] };
    }

    case "foundColony": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const founder = findUnit(game, unitId);
      const partner = founder === null ? null : treatyPartnerAt(game, founder.owner, founder.position);
      // Na zona de um tratado: o primeiro toque avisa, o segundo funda (e quebra o tratado).
      if (partner !== null && !state.confirmBreach) {
        return { ...state, confirmBreach: true, journal: [{ key: "journal.treatyWarning", keyParams: { nation: nationKeyOf(game, partner) } }] };
      }
      const result = foundColony(game, unitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const colony = colonyAt(result.state, findUnit(result.state, unitId)?.position ?? { x: -1, y: -1 });
      const advanced = afterAction(state, result.state, unitId);
      return {
        ...advanced,
        confirmBreach: false,
        journal: [
          ...(colony === null ? [] : [{ key: "journal.colonyFounded" as const, params: { colony: colony.name } }]),
          ...(partner === null ? [] : [{ key: "journal.treatyBroken" as const, keyParams: { nation: nationKeyOf(game, partner) } }])
        ],
        openColonyId: colony?.id ?? null,
        colonyTab: "lands",
        colonyPickId: null
      };
    }

    case "unload":
      return colonyAction(state, unloadUnit(game, action.unitId));

    case "board":
      return colonyAction(state, boardShip(game, action.unitId, action.shipId));

    case "openColony":
      return { ...state, openColonyId: action.colonyId, colonyPickId: null, colonyTab: action.tab ?? "lands", journal: [] };

    case "openSelectedColony": {
      const unit = state.selectedUnitId === null ? null : findUnit(game, state.selectedUnitId);
      const colony = unit === null ? null : colonyAt(game, unit.position);
      if (colony === null || colony.owner !== game.currentPlayerId) return state;
      return { ...state, openColonyId: colony.id, colonyPickId: null, colonyTab: "lands", journal: [] };
    }

    case "closeColony":
      return { ...state, openColonyId: null, colonyPickId: null };

    case "pickColonist":
      return { ...state, colonyPickId: action.unitId === state.colonyPickId ? null : action.unitId, journal: [] };

    case "workTile": {
      const colony = state.openColonyId === null ? null : findColony(game, state.openColonyId);
      if (colony === null) return state;
      const terrain = terrainAt(game.map, action.position);
      if (terrain === null) return state;

      const worker = game.units.find(
        (u) => u.work?.colonyId === colony.id && u.work.job.kind === "tile" && samePosition(u.work.job.position, action.position)
      );

      // Sem colono escolhido: tocar num tile trabalhado escolhe quem está nele.
      if (state.colonyPickId === null) {
        return worker === undefined ? state : { ...state, colonyPickId: worker.id };
      }

      // Tocar de novo no tile do próprio colono troca o bem produzido.
      const picked = findUnit(game, state.colonyPickId);
      const job = picked?.work?.job;
      const good =
        job !== undefined && job.kind === "tile" && samePosition(job.position, action.position)
          ? nextTileGood(tileGoods(terrain), job.good)
          : defaultTileGood(terrain);
      const keepPick = job !== undefined && job.kind === "tile" && samePosition(job.position, action.position);
      return colonyAction(state, assignWork(game, state.colonyPickId, colony.id, { kind: "tile", position: action.position, good }), keepPick);
    }

    case "workBuilding": {
      if (state.colonyPickId === null || state.openColonyId === null) return state;
      return colonyAction(state, assignWork(game, state.colonyPickId, state.openColonyId, { kind: "building", building: action.building }));
    }

    case "organizeColony": {
      const result = organizeColony(game, action.colonyId, action.focus);
      if (!result.ok) return state;
      return { ...state, game: result.state, journal: [{ key: `journal.focus.${action.focus}` }] };
    }

    case "releaseWork":
      return colonyAction(state, releaseWork(game, action.unitId));

    case "arm":
      return colonyAction(state, armColonist(game, action.unitId));

    case "disarm":
      return colonyAction(state, disarmSoldier(game, action.unitId));

    case "ordain":
      return colonyAction(state, ordainMissionary(game, action.unitId));

    case "releaseMissionary":
      return colonyAction(state, releaseMissionary(game, action.unitId));

    case "setConstruction": {
      if (state.openColonyId === null) return state;
      return colonyAction(state, setConstruction(game, state.openColonyId, action.building), true);
    }

    case "loadGoods":
      return colonyAction(state, loadGoods(game, action.shipId, action.good, action.amount), true);

    case "unloadGoods":
      return colonyAction(state, unloadGoods(game, action.shipId, action.good, action.amount), true);

    case "sailToEurope": {
      if (state.selectedUnitId === null) return state;
      const result = sailToEurope(game, state.selectedUnitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return selectNext({ ...state, journal: [] }, result.state, state.selectedUnitId);
    }

    case "openEurope": {
      const docked = game.units.find((u) => u.owner === game.currentPlayerId && u.europe?.status === "docked" && UNIT_INFO[u.kind].domain === "sea");
      return { ...state, europeOpen: true, openColonyId: null, europeShipId: action.shipId ?? state.europeShipId ?? docked?.id ?? null, journal: [] };
    }

    case "closeEurope":
      return { ...state, europeOpen: false };

    case "chooseEuropeShip":
      return { ...state, europeShipId: action.shipId };

    case "sell":
      if (state.europeShipId === null) return state;
      return colonyAction(state, sellGoods(game, state.europeShipId, action.good, action.amount), true);

    case "buy":
      if (state.europeShipId === null) return state;
      return colonyAction(state, buyGoods(game, state.europeShipId, action.good, action.amount), true);

    case "sailToNewWorld": {
      const result = sailToNewWorld(game, action.shipId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, europeShipId: state.europeShipId === action.shipId ? null : state.europeShipId };
    }

    case "purchase":
      return colonyAction(state, purchaseUnit(game, action.kind), true);

    case "hireRecruit":
      return colonyAction(state, purchaseRecruit(game, action.slot), true);

    case "boardInEurope":
      return colonyAction(state, boardInEurope(game, action.unitId, action.shipId), true);

    case "leaveShipInEurope":
      return colonyAction(state, leaveShipInEurope(game, action.unitId), true);

    case "answerTax": {
      const demand = findPlayer(game, game.currentPlayerId)?.taxDemand ?? null;
      const result = answerTaxDemand(game, action.accept);
      if (!result.ok || demand === null) return state;
      const entry: JournalEntry = action.accept
        ? { key: "journal.taxAccepted", params: { rate: demand.rate } }
        : { key: "journal.boycott", keyParams: { good: GOOD_NAME_KEYS[demand.good] } };
      return { ...state, game: result.state, journal: [entry] };
    }

    case "liftBoycott":
      return colonyAction(state, liftBoycott(game, action.good), true);

    case "closeSettlement":
      return { ...state, openSettlementId: null, confirmAttack: false };

    case "giftAlly":
      return nativeAction(state, giftAlly(game, game.currentPlayerId, action.settlementId));

    case "speakToChief":
    case "learnSkill":
    case "giveGift":
    case "attackSettlement":
    case "sellToSettlement":
    case "buyFromSettlement":
    case "foundMission":
    case "buyLand":
    case "giveGoods":
    case "hireGuide":
    case "formAlliance":
    case "demandTribute": {
      if (state.selectedUnitId === null || state.openSettlementId === null) return state;
      const unitId = state.selectedUnitId;
      const settlementId = state.openSettlementId;
      if (action.type === "speakToChief") return nativeAction(state, speakToChief(game, unitId, settlementId));
      if (action.type === "learnSkill") return nativeAction(state, learnSkill(game, unitId, settlementId));
      if (action.type === "giveGift") return nativeAction(state, giveGift(game, unitId, settlementId));
      if (action.type === "attackSettlement") return nativeAction(state, attackSettlement(game, unitId, settlementId), true);
      if (action.type === "sellToSettlement") return nativeAction(state, sellToSettlement(game, unitId, settlementId, action.good));
      if (action.type === "foundMission") return nativeAction(state, foundMission(game, unitId, settlementId));
      if (action.type === "buyLand") return nativeAction(state, buyLand(game, unitId, settlementId));
      if (action.type === "giveGoods") return nativeAction(state, giveGoods(game, unitId, settlementId, action.good));
      if (action.type === "hireGuide") return nativeAction(state, hireGuide(game, unitId, settlementId));
      if (action.type === "demandTribute") return nativeAction(state, demandTribute(game, unitId, settlementId));
      if (action.type === "formAlliance") return nativeAction(state, formAlliance(game, unitId, settlementId));
      return nativeAction(state, buyFromSettlement(game, unitId, settlementId));
    }

    case "requestAttack":
      return { ...state, confirmAttack: true };

    case "openCouncil":
      return { ...state, councilOpen: true, confirmDeclare: false, journal: [] };

    case "closeBattle":
      return { ...state, battle: null, battleAtEnd: false, live: null };

    case "fightBattle": {
      const locked = lockDefense(game, action.colonyId, action.defense);
      if (!locked.ok) return { ...state, journal: journalForError(locked.error) };
      return { ...state, game: locked.state, live: action.colonyId };
    }

    case "playBattle":
      return { ...state, live: action.colonyId };

    case "finishBattle": {
      const result = resolvePendingBattle(game, action.colonyId, null, action.orders);
      if (!result.ok) return { ...state, live: null, journal: journalForError(result.error) };
      return { ...state, game: result.state, live: null, battle: null, journal: [journalForEvent(result.state, result.event)] };
    }

    case "cancelAssault":
      return { ...state, assault: null };

    case "launchAssault": {
      const result = colonyAssault(game, action.attackerIds, action.colonyId, action.plan, action.live);
      if (!result.ok) return { ...state, assault: null, journal: journalForError(result.error) };
      const outcome = result.outcome;
      const colony = findColony(result.state, action.colonyId)?.name ?? "";
      const entry: JournalEntry =
        outcome.kind === "pending"
          ? { key: "journal.battleScheduled", params: { colony } }
          : outcome.kind === "won"
            ? { key: "journal.colonyConquered", params: { colony } }
            : { key: "journal.attackLost", keyParams: { nation: nationKeyOf(game, outcome.defenderOwner) } };
      const lead = action.attackerIds[0] ?? "";
      // Ataque ao vivo contra a IA: a batalha fica marcada e a tela abre para jogar.
      const mine = result.state.pendingBattles.some((b) => b.setup.colonyId === action.colonyId && b.resolver === game.currentPlayerId);
      if (outcome.kind === "pending" && mine) return { ...state, game: result.state, assault: null, live: action.colonyId, journal: [] };
      return {
        ...afterAction({ ...state, assault: null }, result.state, lead),
        journal: [entry],
        battle: outcome.battle ?? null,
        battleAtEnd: action.plan === null
      };
    }

    case "defendBattle": {
      const result = resolvePendingBattle(game, action.colonyId, action.defense);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, battle: result.record, battleAtEnd: action.defense === null, journal: [journalForEvent(result.state, result.event)] };
    }

    case "closeCouncil":
      return { ...state, councilOpen: false, confirmDeclare: false };

    case "chooseFather":
      return colonyAction(state, chooseFather(game, action.father), true);

    case "requestDeclare":
      return { ...state, confirmDeclare: true };

    case "petitionSelfRule": {
      const result = petitionSelfRule(game);
      if (!result.ok) return state;
      return { ...state, game: result.state, councilOpen: false, confirmDeclare: false, journal: [{ key: "journal.petitionGranted" }] };
    }

    case "negotiateAutonomy": {
      const result = negotiateAutonomy(game);
      if (!result.ok) return state;
      return { ...state, game: result.state, councilOpen: false, confirmDeclare: false, journal: [{ key: "journal.autonomySigned" }] };
    }

    case "declareIndependence": {
      const result = declareIndependence(game);
      if (!result.ok) return { ...state, confirmDeclare: false, journal: journalForError(result.error) };
      return { ...state, game: result.state, confirmDeclare: false, journal: [{ key: "journal.independenceDeclared" }] };
    }

    case "dismissOutcome":
      return { ...state, outcomeDismissed: true };

    case "openDiplomacy":
      return { ...state, diplomacyOpen: true, journal: [] };

    case "closeDiplomacy":
      return { ...state, diplomacyOpen: false };

    case "showOnMap":
      return { ...state, diplomacyOpen: false, focus: focusOn(state, action.position) };

    case "declareWar": {
      const result = declareWar(game, game.currentPlayerId, action.rivalId);
      if (!result.ok) return { ...state, journal: journalForError(result.error === "refused" ? "no-relation" : result.error) };
      return {
        ...state,
        game: result.state,
        journal: [{ key: "journal.warDeclared", keyParams: { nation: nationKeyOf(game, game.currentPlayerId), target: nationKeyOf(game, action.rivalId) } }]
      };
    }

    case "sellColony": {
      const name = findColony(game, action.colonyId)?.name ?? "";
      const before = findPlayer(game, game.currentPlayerId)?.gold ?? 0;
      const result = sellColony(game, action.colonyId, action.rivalId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const gold = (findPlayer(result.state, game.currentPlayerId)?.gold ?? 0) - before;
      return {
        ...state,
        game: result.state,
        selectedUnitId: findUnit(result.state, state.selectedUnitId ?? "")?.owner === game.currentPlayerId ? state.selectedUnitId : null,
        journal: [{ key: "journal.colonySold", params: { colony: name, gold }, keyParams: { nation: nationKeyOf(game, action.rivalId) } }]
      };
    }

    case "buyColony": {
      const colony = findColony(game, action.colonyId);
      const before = findPlayer(game, game.currentPlayerId)?.gold ?? 0;
      const result = buyColony(game, action.colonyId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const gold = before - (findPlayer(result.state, game.currentPlayerId)?.gold ?? 0);
      return {
        ...state,
        game: result.state,
        journal: [
          {
            key: "journal.colonyBought",
            params: { colony: colony?.name ?? "", gold },
            keyParams: { nation: nationKeyOf(game, colony?.owner ?? "") }
          }
        ]
      };
    }

    case "swapColonies": {
      const mine = findColony(game, action.mineId);
      const theirs = findColony(game, action.theirsId);
      const result = swapColonies(game, action.mineId, action.theirsId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return {
        ...state,
        game: result.state,
        selectedUnitId: findUnit(result.state, state.selectedUnitId ?? "")?.owner === game.currentPlayerId ? state.selectedUnitId : null,
        journal: [{ key: "journal.coloniesSwapped", params: { mine: mine?.name ?? "", theirs: theirs?.name ?? "" } }]
      };
    }

    case "proposeTreaty": {
      const result = proposeTreaty(game, game.currentPlayerId, action.rivalId);
      const keyParams = { nation: nationKeyOf(game, action.rivalId) };
      if (!result.ok) {
        return { ...state, journal: result.error === "refused" ? [{ key: "journal.treatyRefused", keyParams }] : journalForError(result.error) };
      }
      return { ...state, game: result.state, journal: [{ key: "journal.treatySigned", params: { radius: TREATY_RADIUS }, keyParams }] };
    }

    case "renounceTreaty": {
      const result = renounceTreaty(game, game.currentPlayerId, action.rivalId);
      if (!result.ok) return { ...state, journal: journalForError(result.error === "refused" ? "no-treaty" : result.error) };
      return { ...state, game: result.state, journal: [{ key: "journal.treatyRenounced", keyParams: { nation: nationKeyOf(game, action.rivalId) } }] };
    }

    case "openEmbassy": {
      const result = openEmbassy(game, game.currentPlayerId, action.rivalId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, journal: [{ key: "journal.embassyOpened", keyParams: { nation: nationKeyOf(game, action.rivalId) } }] };
    }

    case "sendGold": {
      const result = sendGold(game, game.currentPlayerId, action.rivalId, action.gold);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return {
        ...state,
        game: result.state,
        journal: [{ key: "journal.goldSent", params: { gold: action.gold }, keyParams: { nation: nationKeyOf(game, action.rivalId) } }]
      };
    }

    case "escort": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const result = startEscort(game, unitId, action.targetId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...selectNext({ ...state, journal: [] }, result.state, unitId), journal: [{ key: "journal.escortStarted" }] };
    }

    case "answerCrown": {
      const result = answerCrownRequest(game, game.currentPlayerId, action.accept);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, journal: [{ key: action.accept ? "journal.crownAccepted" : "journal.crownRefused" }] };
    }

    case "resolveEvent": {
      const pending = findPlayer(game, game.currentPlayerId)?.pendingEvent ?? null;
      const result = resolveEvent(game, game.currentPlayerId, action.choice);
      if (!result.ok || pending === null) return { ...state, journal: journalForError(result.ok ? "no-event" : result.error) };
      const [lucky, unlucky] = EVENT_KEYS[pending.card].results[action.choice] ?? ["event.label", null];
      const key = result.result.lucky || unlucky === null ? lucky : unlucky;
      const colony = game.colonies.find((c) => c.id === pending.colonyId)?.name ?? "";
      const rival = pending.otherId === null ? null : findPlayer(game, pending.otherId);
      return {
        ...state,
        game: result.state,
        journal: [
          {
            key,
            params: { colony, amount: result.result.amount },
            keyParams: rival === null ? {} : { nation: NATION_NAME_KEYS[rival.nation] }
          }
        ]
      };
    }

    case "answerRivalDemand": {
      const result = answerRivalDemand(game, game.currentPlayerId, action.accept);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return { ...state, game: result.state, journal: [{ key: action.accept ? "journal.demandPaid" : "journal.demandRefused" }] };
    }

    case "sellToRival": {
      if (state.selectedUnitId === null) return state;
      const result = sellToRivalColony(game, state.selectedUnitId, action.colonyId, action.good);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const gold = (result.state.players.find((p) => p.id === game.currentPlayerId)?.gold ?? 0) - (game.players.find((p) => p.id === game.currentPlayerId)?.gold ?? 0);
      return {
        ...state,
        game: result.state,
        journal: [{ key: "journal.soldToRival", params: { gold, colony: game.colonies.find((c) => c.id === action.colonyId)?.name ?? "" } }]
      };
    }

    case "proposePeace": {
      const result = proposePeace(game, game.currentPlayerId, action.rivalId);
      if (!result.ok) {
        if (result.error === "refused") return { ...state, journal: [{ key: "journal.peaceRefused", keyParams: { nation: nationKeyOf(game, action.rivalId) } }] };
        return { ...state, journal: journalForError(result.error) };
      }
      return { ...state, game: result.state, journal: [{ key: "journal.peaceSigned", keyParams: { nation: nationKeyOf(game, action.rivalId) } }] };
    }
  }
};
