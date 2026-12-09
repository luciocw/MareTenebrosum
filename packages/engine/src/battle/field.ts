/**
 * O campo de batalha: uma grade de 7×11 gerada das casas do mapa em volta da colônia.
 * O inimigo entra por cima (o lado de onde veio no mapa) e a colônia fica embaixo, no meio.
 */
import { inBounds, isWaterAt, terrainAt, tileIndex } from "../map.ts";
import type { GameState, Position } from "../types.ts";
import { type BattleField, type CellKind, FIELD_HEIGHT, FIELD_WIDTH, TOWN_ROW, WALL_ROW } from "./types.ts";

/** Pontos de vida do portão da paliçada. */
export const GATE_HP = 300;

export const cellIndex = (field: { readonly width: number }, cell: Position): number => cell.y * field.width + cell.x;

export const inField = (field: { readonly width: number; readonly height: number }, cell: Position): boolean =>
  cell.x >= 0 && cell.y >= 0 && cell.x < field.width && cell.y < field.height;

export const cellAt = (field: BattleField, cell: Position): CellKind | null =>
  inField(field, cell) ? (field.cells[cellIndex(field, cell)] ?? null) : null;

/** Dá para pisar (o portão conta: o atacante precisa derrubá-lo antes). */
export const isPassable = (kind: CellKind | null): boolean => kind !== null && kind !== "water" && kind !== "wall";

/** Distância em casas, contando diagonais. */
export const cellDistance = (a: Position, b: Position): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

const STEPS: readonly Position[] = [
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: -1, y: -1 },
  { x: 1, y: -1 }
];

/** Vizinhos dentro do campo (primeiro para baixo, depois para os lados, por último para cima). */
export const cellNeighbors = (field: { readonly width: number; readonly height: number }, cell: Position): Position[] =>
  STEPS.map((d) => ({ x: cell.x + d.x, y: cell.y + d.y })).filter((p) => inField(field, p));

/** Distância a pé até o centro, para cada casa (-1 = sem caminho). */
export const distanceToCenter = (field: BattleField): readonly number[] => {
  const distance = field.cells.map(() => -1);
  distance[cellIndex(field, field.center)] = 0;
  const queue: Position[] = [field.center];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current === undefined) break;
    const here = distance[cellIndex(field, current)] ?? 0;
    for (const next of cellNeighbors(field, current)) {
      const index = cellIndex(field, next);
      if (distance[index] !== -1 || !isPassable(field.cells[index] ?? null)) continue;
      distance[index] = here + 1;
      queue.push(next);
    }
  }
  return distance;
};

/** Direção principal (só norte, sul, leste ou oeste) de onde veio o ataque. */
export const attackDirection = (colony: Position, from: Position): Position => {
  const dx = Math.sign(from.x - colony.x);
  const dy = Math.sign(from.y - colony.y);
  if (Math.abs(from.y - colony.y) >= Math.abs(from.x - colony.x) && dy !== 0) return { x: 0, y: dy };
  if (dx !== 0) return { x: dx, y: 0 };
  return { x: 0, y: -1 };
};

/**
 * Casa do mapa que corresponde a uma casa do campo. As 4 linhas de cima ficam
 * a 2 casas da colônia, as 4 do meio a 1 casa, e as 3 de baixo são a própria colônia.
 */
export const mapTileForCell = (colony: Position, forward: Position, cell: Position): Position => {
  const ahead = cell.y >= TOWN_ROW ? 0 : cell.y >= 4 ? 1 : 2;
  const lateral = cell.x <= 1 ? -1 : cell.x >= FIELD_WIDTH - 2 ? 1 : 0;
  // O lado direito da tela é o "lado" do avanço girado 90°.
  const side = { x: -forward.y, y: forward.x };
  return { x: colony.x + forward.x * ahead + side.x * lateral, y: colony.y + forward.y * ahead + side.y * lateral };
};

const ENTRY_COLUMNS: readonly number[] = [1, 3, 5];

/** Terreno do campo a partir de uma casa do mapa. */
export type TerrainReader = (state: GameState, tile: Position) => CellKind;

/**
 * Mata e pântano viram mata (atrasa quem anda, protege quem defende); colina e montanha viram
 * colina (mais alcance); estrada acelera; água bloqueia; o resto é campo aberto.
 */
export const mapTerrain: TerrainReader = (state, tile) => {
  if (!inBounds(state.map, tile)) return "open";
  if (isWaterAt(state.map, tile)) return "water";
  if (state.roads.includes(tileIndex(state.map, tile))) return "road";
  const terrain = terrainAt(state.map, tile);
  if (terrain === "forest" || terrain === "marsh") return "forest";
  if (terrain === "hills" || terrain === "mountains") return "hill";
  return "open";
};

/**
 * Monta o campo: terreno do mapa em volta, a vila embaixo e a paliçada (se houver).
 * Entradas sem caminho até o centro são descartadas; se nenhuma sobrar, a água vira vau.
 */
export const buildField = (
  state: GameState,
  colony: Position,
  from: Position,
  stockade: boolean,
  readTerrain: TerrainReader = mapTerrain
): BattleField => {
  const forward = attackDirection(colony, from);
  const center = { x: Math.floor(FIELD_WIDTH / 2), y: FIELD_HEIGHT - 1 };
  const cells: CellKind[] = [];
  for (let y = 0; y < FIELD_HEIGHT; y++) {
    for (let x = 0; x < FIELD_WIDTH; x++) {
      const terrain = readTerrain(state, mapTileForCell(colony, forward, { x, y }));
      if (y >= TOWN_ROW) cells.push(terrain === "water" && x !== center.x ? "water" : "town");
      else if (y === WALL_ROW && stockade && terrain !== "water") cells.push(x === center.x ? "gate" : "wall");
      else cells.push(terrain);
    }
  }
  // O portão precisa de uma casa livre na frente e atrás.
  const gate = { x: center.x, y: WALL_ROW };
  if (stockade) {
    cells[cellIndex({ width: FIELD_WIDTH }, gate)] = "gate";
    for (const y of [WALL_ROW - 1, TOWN_ROW]) {
      const index = cellIndex({ width: FIELD_WIDTH }, { x: center.x, y });
      if (cells[index] === "water") cells[index] = y >= TOWN_ROW ? "town" : "open";
    }
  }
  const draft: BattleField = {
    width: FIELD_WIDTH,
    height: FIELD_HEIGHT,
    cells,
    center,
    gateHp: stockade ? GATE_HP : 0,
    entries: ENTRY_COLUMNS.map((x) => ({ x, y: 0 }))
  };
  const reachable = (field: BattleField): Position[] => {
    const distance = distanceToCenter(field);
    return field.entries.filter((e) => (distance[cellIndex(field, e)] ?? -1) >= 0);
  };
  const entries = reachable(draft);
  if (entries.length > 0) return { ...draft, entries };
  // Nenhuma entrada chega ao centro: a água rasa vira vau.
  const forded: BattleField = { ...draft, cells: cells.map((c) => (c === "water" ? "open" : c)) };
  return { ...forded, entries: reachable(forded) };
};
