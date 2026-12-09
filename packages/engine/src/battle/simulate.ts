/**
 * Simulação da batalha em passos fixos (10 por segundo), só com números inteiros
 * e sorteio pela seed: o mesmo posicionamento e as mesmas ordens dão sempre o mesmo resultado,
 * em qualquer aparelho. A tela só reproduz os quadros que saem daqui.
 */
import { hashInt } from "../rng.ts";
import type { Position } from "../types.ts";
import { cellAt, cellDistance, cellIndex, cellNeighbors, distanceToCenter, isPassable } from "./field.ts";
import {
  type BattleFrame,
  type BattleOrder,
  type BattleOrderKind,
  type BattlePlacement,
  type BattleResult,
  type BattleSetup,
  type BattleSide,
  type Combatant,
  type FighterAction,
  HOLD_TICKS,
  MAX_TICKS,
  type Shot,
  TOWN_ROW,
  WALL_ROW,
  WAVE_GAP
} from "./types.ts";

/** Quem luta, com o que muda a cada passo (só existe dentro da simulação). */
interface Fighter {
  readonly c: Combatant;
  readonly index: number;
  x: number;
  y: number;
  hp: number;
  cooldown: number;
  moveWait: number;
  down: boolean;
  knockouts: number;
  fought: boolean;
  /** Passo a partir do qual pode entrar em campo. */
  arrives: number;
  entry: Position | null;
  /** Lugar marcado (defensores), usado quando entra depois do início. */
  post: Position | null;
  action: FighterAction;
}

export interface SimulationOptions {
  /** Guardar os quadros para a tela (a resolução automática não precisa). */
  readonly record?: boolean;
}

export interface Simulation {
  readonly result: BattleResult;
  readonly frames: readonly BattleFrame[];
}

const NEVER = Number.MAX_SAFE_INTEGER;

const onField = (f: Fighter): boolean => !f.down && f.x >= 0;

/** Proteção de quem defende: atrás da paliçada leva metade do dano; na vila sem paliçada, 3/4. */
const coverPercent = (setup: BattleSetup, f: Fighter): number => {
  if (f.c.side !== "defense") return 100;
  if (setup.field.gateHp > 0 && f.y > WALL_ROW) return 50;
  if (f.y >= TOWN_ROW) return 75;
  return 100;
};

export const simulateBattle = (
  setup: BattleSetup,
  placement: BattlePlacement,
  orders: readonly BattleOrder[],
  options: SimulationOptions = {}
): Simulation => {
  const { field } = setup;
  const distance = distanceToCenter(field);
  const record = options.record === true;
  const frames: BattleFrame[] = [];
  let gateHp = field.gateHp;
  let hold = 0;

  const fighters: Fighter[] = setup.combatants.map((c, index) => {
    const base: Fighter = {
      c,
      index,
      x: -1,
      y: -1,
      hp: c.hp,
      cooldown: 0,
      moveWait: 0,
      down: false,
      knockouts: 0,
      fought: false,
      arrives: NEVER,
      entry: null,
      post: null,
      action: "wait"
    };
    if (c.side === "defense") {
      const spot = placement.defense.find((p) => p.id === c.id);
      if (spot === undefined) return base;
      return { ...base, post: spot.cell, arrives: c.reserve ? NEVER : 0 };
    }
    const plan = placement.attack.find((p) => p.id === c.id);
    const entry = field.entries[plan?.entry ?? 0] ?? field.entries[0] ?? null;
    return { ...base, entry, arrives: Math.max(0, plan?.wave ?? 0) * WAVE_GAP };
  });

  const occupant = (cell: Position): Fighter | null =>
    fighters.find((f) => onField(f) && f.x === cell.x && f.y === cell.y) ?? null;

  const isFree = (cell: Position): boolean => {
    const kind = cellAt(field, cell);
    if (!isPassable(kind)) return false;
    if (kind === "gate" && gateHp > 0) return false;
    return occupant(cell) === null;
  };

  /** O inimigo mais perto ao alcance (empate: o mais ferido, depois a ordem). */
  const targetOf = (f: Fighter): Fighter | null => {
    let best: Fighter | null = null;
    let bestKey = NEVER;
    for (const other of fighters) {
      if (other.c.side === f.c.side || !onField(other)) continue;
      const d = cellDistance(f, other);
      if (d > f.c.range) continue;
      const key = d * 1_000_000 + other.hp * 100 + other.index;
      if (key < bestKey) {
        best = other;
        bestKey = key;
      }
    }
    return best;
  };

  const strike = (f: Fighter, target: Fighter, tick: number, shots: Shot[]): void => {
    const roll = hashInt(setup.seed, tick, f.index) % 100;
    const hit = roll < f.c.accuracy;
    shots.push({ from: f.c.id, to: { x: target.x, y: target.y }, hit });
    f.cooldown = f.c.reload;
    f.action = f.c.range > 1 ? "fire" : "melee";
    f.fought = true;
    target.fought = true;
    if (!hit) return;
    target.hp -= Math.max(1, Math.trunc((f.c.damage * coverPercent(setup, target)) / 100));
    if (target.hp > 0) return;
    target.hp = 0;
    target.down = true;
    target.action = "down";
    f.knockouts += 1;
  };

  /** O atacante anda para a casa livre mais perto do centro; um portão de pé é derrubado antes. */
  const advance = (f: Fighter, shots: Shot[]): void => {
    if (f.moveWait > 0) return;
    const here = distance[cellIndex(field, f)] ?? -1;
    const options = cellNeighbors(field, f)
      .map((cell) => ({ cell, d: distance[cellIndex(field, cell)] ?? -1 }))
      .filter((o) => o.d >= 0 && (here < 0 || o.d < here))
      .sort((a, b) => a.d - b.d);
    for (const { cell } of options) {
      if (cellAt(field, cell) === "gate" && gateHp > 0) {
        if (f.cooldown > 0) return;
        gateHp = Math.max(0, gateHp - f.c.damage);
        shots.push({ from: f.c.id, to: cell, hit: true });
        f.cooldown = f.c.reload;
        f.action = "melee";
        f.fought = true;
        return;
      }
      if (!isFree(cell)) continue;
      f.x = cell.x;
      f.y = cell.y;
      f.moveWait = f.c.step;
      f.action = "move";
      return;
    }
  };

  const enter = (f: Fighter, tick: number): void => {
    if (f.down || f.x >= 0 || tick < f.arrives) return;
    const spot = f.c.side === "attack" ? f.entry : f.post;
    if (spot === null || !isFree(spot)) return;
    f.x = spot.x;
    f.y = spot.y;
    f.moveWait = f.c.step;
    f.action = "idle";
  };

  const alive = (side: BattleSide): number =>
    fighters.filter((f) => f.c.side === side && !f.down && f.arrives !== NEVER).length;

  const finish = (winner: BattleSide, end: BattleResult["end"], ticks: number): Simulation => ({
    result: {
      winner,
      end,
      ticks,
      militiaCalled: false,
      fighters: fighters.map((f) => ({ id: f.c.id, hp: f.hp, down: f.down, knockouts: f.knockouts, fought: f.fought || f.x >= 0 }))
    },
    frames
  });

  for (let tick = 0; tick < MAX_TICKS; tick++) {
    const shots: Shot[] = [];
    const executed: BattleOrderKind[] = [];
    for (const order of orders) {
      if (order.tick !== tick) continue;
      executed.push(order.kind);
      if (order.kind === "retreat") return finish("defense", "retreat", tick);
    }

    for (const f of fighters) {
      if (f.down) continue;
      if (f.x < 0) {
        enter(f, tick);
        continue;
      }
      f.action = "idle";
      if (f.cooldown > 0) f.cooldown -= 1;
      if (f.moveWait > 0) f.moveWait -= 1;
      const target = targetOf(f);
      if (target !== null) {
        if (f.cooldown === 0) strike(f, target, tick, shots);
        continue;
      }
      if (f.c.side === "attack") advance(f, shots);
    }

    const atCenter = occupant(field.center);
    hold = atCenter !== null && atCenter.c.side === "attack" ? hold + 1 : 0;

    if (record) {
      frames.push({
        tick,
        gateHp,
        shots,
        orders: executed,
        fighters: fighters.map((f) => ({ id: f.c.id, x: f.x, y: f.y, hp: f.hp, action: f.down ? "down" : f.x < 0 ? "wait" : f.action }))
      });
    }

    if (alive("attack") === 0) return finish("defense", "routed", tick + 1);
    if (hold >= HOLD_TICKS) return finish("attack", "center", tick + 1);
    if (alive("defense") === 0) return finish("attack", "routed", tick + 1);
  }
  return finish("defense", "time", MAX_TICKS);
};
