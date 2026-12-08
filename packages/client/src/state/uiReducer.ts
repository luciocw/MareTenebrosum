import {
  armColonist,
  assignWork,
  boardShip,
  clearDestination,
  colonyAt,
  createGame,
  defaultTileGood,
  disarmSoldier,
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
  type ColonyError,
  type GameEvent,
  type GameState,
  type MoveError,
  type NationId,
  type Position
} from "@mare/engine";
import type { MessageKey } from "../i18n/ptBR.ts";
import { buildingNameKey, GOOD_NAME_KEYS } from "../i18n/names.ts";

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

export interface UiState {
  readonly game: GameState | null;
  readonly selectedUnitId: string | null;
  readonly journal: readonly JournalEntry[];
  readonly focus: CameraFocus | null;
  /** Colônia aberta na tela da colônia, ou null. */
  readonly openColonyId: string | null;
  /** Colono escolhido na tela da colônia, esperando um destino. */
  readonly colonyPickId: string | null;
}

export type UiAction =
  | { readonly type: "newGame"; readonly nation: NationId; readonly seed: number }
  | { readonly type: "loadGame"; readonly game: GameState }
  | { readonly type: "abandonGame" }
  | { readonly type: "select"; readonly unitId: string }
  | { readonly type: "tapTile"; readonly position: Position }
  | { readonly type: "step"; readonly dx: number; readonly dy: number }
  | { readonly type: "nextUnit" }
  | { readonly type: "skipUnit" }
  | { readonly type: "cancelOrder" }
  | { readonly type: "endTurn" }
  | { readonly type: "foundColony" }
  | { readonly type: "unload"; readonly unitId: string }
  | { readonly type: "board"; readonly unitId: string; readonly shipId: string }
  | { readonly type: "openColony"; readonly colonyId: string }
  | { readonly type: "closeColony" }
  | { readonly type: "pickColonist"; readonly unitId: string | null }
  | { readonly type: "workTile"; readonly position: Position }
  | { readonly type: "workBuilding"; readonly building: BuildingKind }
  | { readonly type: "releaseWork"; readonly unitId: string }
  | { readonly type: "arm"; readonly unitId: string }
  | { readonly type: "disarm"; readonly unitId: string }
  | { readonly type: "setConstruction"; readonly building: BuildingKind | null };

export const initialUiState: UiState = {
  game: null,
  selectedUnitId: null,
  journal: [],
  focus: null,
  openColonyId: null,
  colonyPickId: null
};

const journalForError = (error: MoveError | ColonyError): JournalEntry[] => [{ key: `journal.${error}` }];

const focusOn = (state: UiState, position: Position): CameraFocus => ({ position, id: (state.focus?.id ?? 0) + 1 });

/** Traduz um evento do motor numa linha do diário de bordo. */
const journalForEvent = (game: GameState, event: GameEvent): JournalEntry => {
  const colony = findColony(game, event.colonyId)?.name ?? "";
  switch (event.kind) {
    case "colonyFounded":
      return { key: "journal.colonyFounded", params: { colony } };
    case "colonyGrew":
      return { key: "journal.colonyGrew", params: { colony } };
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

const tapTile = (state: UiState, game: GameState, position: Position): UiState => {
  const selected = state.selectedUnitId === null ? null : findUnit(game, state.selectedUnitId);
  const colony = colonyAt(game, position);
  const ownColony = colony !== null && colony.owner === game.currentPlayerId ? colony : null;

  // Colônia própria: abre a tela se não há unidade a caminho dela.
  if (ownColony !== null && (selected === null || samePosition(selected.position, position))) {
    return { ...state, openColonyId: ownColony.id, colonyPickId: null, journal: [] };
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
  const result = moveAlongPath(game, selected.id, position);
  if (!result.ok) return { ...state, journal: journalForError(result.error) };
  return afterAction(state, result.state, selected.id);
};

/** Aplica uma ação da tela da colônia; erro vira linha no diário. */
const colonyAction = (
  state: UiState,
  result: { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: ColonyError | MoveError },
  keepPick = false
): UiState => {
  if (!result.ok) return { ...state, journal: journalForError(result.error) };
  return { ...state, game: result.state, journal: [], colonyPickId: keepPick ? state.colonyPickId : null };
};

export const uiReducer = (state: UiState, action: UiAction): UiState => {
  if (action.type === "newGame") {
    const game = createGame({ seed: action.seed, nation: action.nation });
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
      return { ...state, selectedUnitId: unit.id, journal: [] };
    }

    case "tapTile":
      return tapTile(state, game, action.position);

    case "step": {
      if (state.selectedUnitId === null || state.openColonyId !== null) return state;
      const unit = findUnit(game, state.selectedUnitId);
      if (unit === null) return state;
      const target = { x: unit.position.x + action.dx, y: unit.position.y + action.dy };
      const result = moveUnit(clearDestination(game, unit.id), unit.id, target);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return afterAction({ ...state, focus: focusOn(state, target) }, result.state, unit.id);
    }

    case "nextUnit":
      return selectNext({ ...state, journal: [] }, game, state.selectedUnitId);

    case "skipUnit": {
      if (state.selectedUnitId === null) return state;
      return selectNext({ ...state, journal: [] }, skipUnit(game, state.selectedUnitId), state.selectedUnitId);
    }

    case "cancelOrder": {
      if (state.selectedUnitId === null) return state;
      return { ...state, game: clearDestination(game, state.selectedUnitId) };
    }

    case "endTurn": {
      const next = endTurn(game);
      const selected = selectNext({ ...state, journal: [], openColonyId: null, colonyPickId: null }, next, null);
      const reports = next.reports.map((event) => journalForEvent(next, event));
      return { ...selected, journal: [{ key: "journal.turnBegins", params: { year: next.year } }, ...reports, ...selected.journal] };
    }

    case "foundColony": {
      if (state.selectedUnitId === null) return state;
      const unitId = state.selectedUnitId;
      const result = foundColony(game, unitId);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      const colony = colonyAt(result.state, findUnit(result.state, unitId)?.position ?? { x: -1, y: -1 });
      const advanced = afterAction(state, result.state, unitId);
      return {
        ...advanced,
        journal: colony === null ? [] : [{ key: "journal.colonyFounded", params: { colony: colony.name } }],
        openColonyId: colony?.id ?? null,
        colonyPickId: null
      };
    }

    case "unload":
      return colonyAction(state, unloadUnit(game, action.unitId));

    case "board":
      return colonyAction(state, boardShip(game, action.unitId, action.shipId));

    case "openColony":
      return { ...state, openColonyId: action.colonyId, colonyPickId: null, journal: [] };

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

    case "releaseWork":
      return colonyAction(state, releaseWork(game, action.unitId));

    case "arm":
      return colonyAction(state, armColonist(game, action.unitId));

    case "disarm":
      return colonyAction(state, disarmSoldier(game, action.unitId));

    case "setConstruction": {
      if (state.openColonyId === null) return state;
      return colonyAction(state, setConstruction(game, state.openColonyId, action.building), true);
    }
  }
};
