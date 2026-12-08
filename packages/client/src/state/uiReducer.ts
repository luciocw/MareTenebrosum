import {
  clearDestination,
  createGame,
  endTurn,
  findUnit,
  isWaterAt,
  moveAlongPath,
  moveUnit,
  nextUnitToMove,
  samePosition,
  skipUnit,
  UNIT_INFO,
  unitsAt,
  type GameState,
  type MoveError,
  type NationId,
  type Position
} from "@mare/engine";
import type { MessageKey } from "../i18n/ptBR.ts";

export interface JournalEntry {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
}

/** Pedido para a câmera ir até um ponto; `id` muda a cada pedido. */
export interface CameraFocus {
  readonly position: Position;
  readonly id: number;
}

export interface UiState {
  readonly game: GameState | null;
  readonly selectedUnitId: string | null;
  readonly journal: JournalEntry | null;
  readonly focus: CameraFocus | null;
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
  | { readonly type: "endTurn" };

export const initialUiState: UiState = { game: null, selectedUnitId: null, journal: null, focus: null };

const journalForError = (error: MoveError): JournalEntry => ({ key: `journal.${error}` });

const focusOn = (state: UiState, position: Position): CameraFocus => ({ position, id: (state.focus?.id ?? 0) + 1 });

/** Seleciona a próxima unidade esperando ordens e leva a câmera até ela. */
const selectNext = (state: UiState, game: GameState, afterId: string | null): UiState => {
  const next = nextUnitToMove(game, afterId);
  if (next === null) {
    return { ...state, game, selectedUnitId: null, journal: { key: "journal.allDone" } };
  }
  return { ...state, game, selectedUnitId: next.id, focus: focusOn(state, next.position) };
};

/** Depois de agir, passa para a próxima unidade se esta já terminou. */
const afterAction = (state: UiState, game: GameState, unitId: string): UiState => {
  const unit = findUnit(game, unitId);
  const finished = unit === null || unit.movesLeft === 0 || unit.destination !== null;
  if (!finished) return { ...state, game, journal: null };
  return selectNext({ ...state, journal: null }, game, unitId);
};

const tapTile = (state: UiState, game: GameState, position: Position): UiState => {
  const mine = unitsAt(game, position).filter((unit) => unit.owner === game.currentPlayerId && unit.carriedBy === null);
  const selected = state.selectedUnitId === null ? null : findUnit(game, state.selectedUnitId);

  // Tocar na própria unidade selecionada: nada a fazer.
  if (selected !== null && samePosition(selected.position, position) && selected.carriedBy === null) return state;

  // Unidade de terra tocando um navio na água = embarcar; caso contrário, tocar
  // numa unidade própria a seleciona.
  const wantsToBoard =
    selected !== null && UNIT_INFO[selected.kind].domain === "land" && isWaterAt(game.map, position);
  const firstMine = mine[0];
  if (firstMine !== undefined && !wantsToBoard) {
    return { ...state, selectedUnitId: firstMine.id, journal: null };
  }

  if (selected === null) return state;
  const result = moveAlongPath(game, selected.id, position);
  if (!result.ok) return { ...state, journal: journalForError(result.error) };
  return afterAction(state, result.state, selected.id);
};

export const uiReducer = (state: UiState, action: UiAction): UiState => {
  if (action.type === "newGame") {
    const game = createGame({ seed: action.seed, nation: action.nation });
    const first = nextUnitToMove(game, null);
    return {
      game,
      selectedUnitId: first?.id ?? null,
      journal: { key: "journal.welcome" },
      focus: first === null ? null : focusOn(state, first.position)
    };
  }

  if (action.type === "loadGame") {
    return selectNext({ ...initialUiState, journal: null }, action.game, null);
  }

  if (action.type === "abandonGame") return initialUiState;

  const game = state.game;
  if (game === null) return state;

  switch (action.type) {
    case "select": {
      const unit = findUnit(game, action.unitId);
      if (unit === null) return state;
      return { ...state, selectedUnitId: unit.id, journal: null };
    }

    case "tapTile":
      return tapTile(state, game, action.position);

    case "step": {
      if (state.selectedUnitId === null) return state;
      const unit = findUnit(game, state.selectedUnitId);
      if (unit === null) return state;
      const target = { x: unit.position.x + action.dx, y: unit.position.y + action.dy };
      const result = moveUnit(clearDestination(game, unit.id), unit.id, target);
      if (!result.ok) return { ...state, journal: journalForError(result.error) };
      return afterAction({ ...state, focus: focusOn(state, target) }, result.state, unit.id);
    }

    case "nextUnit":
      return selectNext(state, game, state.selectedUnitId);

    case "skipUnit": {
      if (state.selectedUnitId === null) return state;
      return selectNext(state, skipUnit(game, state.selectedUnitId), state.selectedUnitId);
    }

    case "cancelOrder": {
      if (state.selectedUnitId === null) return state;
      return { ...state, game: clearDestination(game, state.selectedUnitId) };
    }

    case "endTurn": {
      const next = endTurn(game);
      const selected = selectNext(state, next, null);
      return { ...selected, journal: { key: "journal.turnBegins", params: { year: next.year } } };
    }
  }
};
