import type { NationId, Terrain, UnitKind } from "./rules.ts";

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface GameMap {
  readonly width: number;
  readonly height: number;
  /** Terrenos em ordem de linha: índice = y * width + x. */
  readonly tiles: readonly Terrain[];
}

export type PlayerId = string;

export interface Player {
  readonly id: PlayerId;
  readonly nation: NationId;
  /** 1 = tile já explorado, 0 = desconhecido. Mesmo índice dos tiles. */
  readonly explored: readonly number[];
}

export interface Unit {
  readonly id: string;
  readonly kind: UnitKind;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly movesLeft: number;
  /** Id do navio que transporta esta unidade, ou null se está em terra. */
  readonly carriedBy: string | null;
  /** Destino de uma ordem de movimento em andamento, ou null. */
  readonly destination: Position | null;
}

export interface GameState {
  readonly version: 1;
  readonly seed: number;
  readonly turn: number;
  readonly year: number;
  readonly map: GameMap;
  readonly players: readonly Player[];
  readonly currentPlayerId: PlayerId;
  readonly units: readonly Unit[];
  readonly nextUnitId: number;
}
