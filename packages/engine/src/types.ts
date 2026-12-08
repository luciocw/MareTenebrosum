import type { BuildingKind, BuildingLevels, Good, GoodAmounts } from "./economy.ts";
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

/** Onde um colono trabalha dentro da colônia. */
export type Job =
  | { readonly kind: "tile"; readonly position: Position; readonly good: Good }
  | { readonly kind: "building"; readonly building: BuildingKind };

export interface Work {
  readonly colonyId: string;
  readonly job: Job;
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
  /** Trabalho numa colônia, ou null se está livre no mapa. */
  readonly work: Work | null;
}

export interface Colony {
  readonly id: string;
  readonly name: string;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly buildings: BuildingLevels;
  readonly storage: GoodAmounts;
  /** Prédio em construção, ou null. */
  readonly construction: BuildingKind | null;
  readonly hammers: number;
}

/** Acontecimentos do último fim de turno, para o diário de bordo. */
export type GameEvent =
  | { readonly kind: "colonyFounded"; readonly colonyId: string }
  | { readonly kind: "colonyGrew"; readonly colonyId: string; readonly unitId: string }
  | { readonly kind: "colonistStarved"; readonly colonyId: string }
  | { readonly kind: "buildingCompleted"; readonly colonyId: string; readonly building: BuildingKind; readonly level: number }
  | { readonly kind: "constructionNeedsTools"; readonly colonyId: string; readonly building: BuildingKind; readonly tools: number }
  | { readonly kind: "goodsSpoiled"; readonly colonyId: string; readonly good: Good; readonly amount: number };

export interface GameState {
  readonly version: 2;
  readonly seed: number;
  readonly turn: number;
  readonly year: number;
  readonly map: GameMap;
  readonly players: readonly Player[];
  readonly currentPlayerId: PlayerId;
  readonly units: readonly Unit[];
  readonly nextUnitId: number;
  readonly colonies: readonly Colony[];
  readonly nextColonyId: number;
  /** Eventos do último fim de turno. */
  readonly reports: readonly GameEvent[];
}
