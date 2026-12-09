/**
 * Simulação da batalha em passos fixos (10 por segundo), só com números inteiros
 * e sorteio pela seed: o mesmo posicionamento e as mesmas ordens dão sempre o mesmo resultado,
 * em qualquer aparelho. A tela só reproduz os quadros que saem daqui.
 */
import { hashInt } from "../rng.ts";
import type { Position } from "../types.ts";
import { cellAt, cellDistance, cellIndex, cellNeighbors, distanceToCenter, isPassable } from "./field.ts";
import { ambushCells } from "./setup.ts";
import {
  type BattleFrame,
  type BattleOrder,
  type BattleOrderKind,
  type BattlePlacement,
  type BattleResult,
  type BattleSetup,
  type BattleSide,
  CHARGE_COOLDOWN,
  CHARGE_TICKS,
  type Combatant,
  type FighterAction,
  HOLD_TICKS,
  MAX_TICKS,
  MILITIA_TICKS,
  type Shot,
  TOWN_ROW,
  VOLLEY_ACCURACY,
  VOLLEY_COOLDOWN,
  SORTIE_RANGE,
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
  /** Passo em que sai de campo (a milícia volta ao trabalho). */
  leaves: number;
  entry: Position | null;
  /** Lugar marcado (defensores), usado quando entra depois do início. */
  post: Position | null;
  action: FighterAction;
}

export interface SimulationOptions {
  /** Guardar os quadros para a tela (a resolução automática não precisa). */
  readonly record?: boolean;
  /** Lados cujas ordens o computador decide (ver `autoOrder`). */
  readonly auto?: readonly BattleSide[];
}

export interface Simulation {
  readonly result: BattleResult;
  readonly frames: readonly BattleFrame[];
  /** Todas as ordens executadas, as dadas e as do computador: reproduzem a mesma batalha sem `auto`. */
  readonly orders: readonly BattleOrder[];
}

const NEVER = Number.MAX_SAFE_INTEGER;

/** De que lado é cada habilidade. */
export const ORDER_SIDE: Readonly<Record<BattleOrderKind, BattleSide>> = {
  volley: "defense",
  militia: "defense",
  charge: "attack",
  retreat: "attack"
};

/** Dano (%) que chega a quem está atrás da paliçada de pé. */
export const STOCKADE_COVER = 35;

const RANGED_ROLES = new Set(["musket", "regular", "artillery"]);

/** Habilidades que o computador sabe usar. */
const AUTO_KINDS: readonly BattleOrderKind[] = ["volley", "militia"];

export interface AbilityStatus {
  /** A habilidade existe nesta batalha (ex.: milícia só com colonos de reserva). */
  readonly available: boolean;
  /** Passos até poder usar de novo (0 = pronta); NEVER se já foi usada e não volta. */
  readonly wait: number;
}

/**
 * Situação de uma habilidade no passo `tick`, dadas as ordens já dadas antes.
 * A simulação usa a mesma regra para ignorar ordens fora de hora.
 */
export const abilityStatus = (setup: BattleSetup, given: readonly BattleOrder[], kind: BattleOrderKind, tick: number): AbilityStatus => {
  const before = given.filter((o) => o.kind === kind && o.tick < tick);
  const last = before.at(-1)?.tick;
  const side = ORDER_SIDE[kind];
  const has = (test: (c: Combatant) => boolean): boolean => setup.combatants.some((c) => c.side === side && test(c));
  switch (kind) {
    case "volley":
      if (!has((c) => RANGED_ROLES.has(c.role))) return { available: false, wait: NEVER };
      return { available: true, wait: last === undefined ? 0 : Math.max(0, last + VOLLEY_COOLDOWN - tick) };
    case "charge":
      return { available: true, wait: last === undefined ? 0 : Math.max(0, last + CHARGE_COOLDOWN - tick) };
    case "militia":
      if (!has((c) => c.reserve)) return { available: false, wait: NEVER };
      return { available: true, wait: last === undefined ? 0 : NEVER };
    case "retreat":
      return { available: true, wait: last === undefined ? 0 : NEVER };
  }
};

/** Só as ordens válidas, em ordem: do lado certo, na hora certa (a mesma regra da tela). */
export const acceptedOrders = (setup: BattleSetup, orders: readonly BattleOrder[]): BattleOrder[] => {
  const accepted: BattleOrder[] = [];
  for (const order of [...orders].sort((a, b) => a.tick - b.tick)) {
    if (order.tick < 0 || order.tick >= MAX_TICKS) continue;
    if (abilityStatus(setup, accepted, order.kind, order.tick).wait === 0) accepted.push(order);
  }
  return accepted;
};

const onField = (f: Fighter): boolean => !f.down && f.x >= 0;

/** Proteção de quem defende: atrás da paliçada pouco dano passa (o canhão a ignora); na vila ou na mata, 3/4. */
const coverPercent = (setup: BattleSetup, f: Fighter, by: Fighter): number => {
  if (f.c.side !== "defense") return 100;
  if (setup.field.gateHp > 0 && f.y > WALL_ROW && by.c.role !== "artillery") return STOCKADE_COVER;
  if (f.y >= TOWN_ROW || cellAt(setup.field, f) === "forest") return 75;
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
  const plan = acceptedOrders(setup, orders);
  const auto = new Set(options.auto ?? []);
  const done: BattleOrder[] = [];
  const ambush = ambushCells(setup);
  let gateHp = field.gateHp;
  let hold = 0;
  let chargeUntil = -1;
  let militiaCalled = false;

  let warriors = 0;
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
      leaves: NEVER,
      entry: null,
      post: null,
      action: "wait"
    };
    if (c.side === "defense" && c.role === "warrior") {
      const post = ambush[warriors] ?? null;
      warriors += 1;
      return post === null ? base : { ...base, post, arrives: c.delay };
    }
    if (c.side === "defense") {
      const spot = placement.defense.find((p) => p.id === c.id);
      if (spot === undefined) return base;
      return { ...base, post: spot.cell, arrives: c.reserve ? NEVER : c.delay };
    }
    const chosen = placement.attack.find((p) => p.id === c.id);
    const entry = field.entries[chosen?.entry ?? 0] ?? field.entries[0] ?? null;
    return { ...base, entry, arrives: Math.max(0, chosen?.wave ?? 0) * WAVE_GAP + c.delay };
  });

  const occupant = (cell: Position): Fighter | null =>
    fighters.find((f) => onField(f) && f.x === cell.x && f.y === cell.y) ?? null;

  /** Casa livre para andar. A defesa passa pelo próprio portão; o ataque precisa derrubá-lo. */
  const isFree = (cell: Position, side: BattleSide = "attack"): boolean => {
    const kind = cellAt(field, cell);
    if (!isPassable(kind)) return false;
    if (kind === "gate" && gateHp > 0 && side === "attack") return false;
    return occupant(cell) === null;
  };

  /** Alcance: a colina dá uma casa a mais para quem atira. */
  const rangeOf = (f: Fighter): number => f.c.range + (f.c.range > 1 && cellAt(field, f) === "hill" ? 1 : 0);

  /** Passos para a próxima casa: mata atrasa, estrada acelera, carga corre. */
  const stepInto = (f: Fighter, cell: Position, tick: number): number => {
    const kind = cellAt(field, cell);
    const terrain = kind === "forest" ? (f.c.step * 3) / 2 : kind === "road" ? (f.c.step * 3) / 5 : f.c.step;
    const charging = f.c.side === "attack" && tick < chargeUntil;
    return Math.max(1, Math.trunc(charging ? terrain / 2 : terrain));
  };

  /** O inimigo mais perto ao alcance (empate: o mais ferido, depois a ordem). */
  const targetOf = (f: Fighter): Fighter | null => {
    let best: Fighter | null = null;
    let bestKey = NEVER;
    const range = rangeOf(f);
    for (const other of fighters) {
      if (other.c.side === f.c.side || !onField(other)) continue;
      const d = cellDistance(f, other);
      if (d > range) continue;
      const key = d * 1_000_000 + other.hp * 100 + other.index;
      if (key < bestKey) {
        best = other;
        bestKey = key;
      }
    }
    return best;
  };

  const hurt = (f: Fighter, target: Fighter, damage: number): void => {
    target.hp -= Math.max(1, Math.trunc((damage * coverPercent(setup, target, f)) / 100));
    target.fought = true;
    if (target.hp > 0) return;
    target.hp = 0;
    target.down = true;
    target.action = "down";
    f.knockouts += 1;
  };

  const strike = (f: Fighter, target: Fighter, tick: number, shots: Shot[], bonus = 0): void => {
    const roll = hashInt(setup.seed, tick, f.index) % 100;
    const hit = roll < Math.min(95, f.c.accuracy + bonus);
    shots.push({ from: f.c.id, to: { x: target.x, y: target.y }, hit });
    f.cooldown = f.c.reload;
    f.action = f.c.range > 1 ? "fire" : "melee";
    f.fought = true;
    target.fought = true;
    if (!hit) return;
    hurt(f, target, f.c.damage);
    // Canhão: a explosão atinge também quem está em volta do alvo (metade do dano).
    if (!f.c.splash) return;
    for (const other of fighters) {
      if (other === target || other.c.side === f.c.side || !onField(other) || cellDistance(other, target) > 1) continue;
      hurt(f, other, Math.trunc(f.c.damage / 2));
    }
  };

  /** O atacante anda para a casa livre mais perto do centro; um portão de pé é derrubado antes. */
  const advance = (f: Fighter, tick: number, shots: Shot[]): void => {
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
      f.moveWait = stepInto(f, cell, tick);
      f.action = "move";
      return;
    }
  };

  /** Investida: quem luta de perto na defesa vai ao encontro do atacante mais próximo. */
  const sortie = (f: Fighter, tick: number): void => {
    if (f.moveWait > 0 || f.c.range > 1) return;
    let prey: Fighter | null = null;
    for (const other of fighters) {
      if (other.c.side === f.c.side || !onField(other)) continue;
      const d = cellDistance(f, other);
      if (d > SORTIE_RANGE) continue;
      if (prey === null || d < cellDistance(f, prey) || (d === cellDistance(f, prey) && other.index < prey.index)) prey = other;
    }
    if (prey === null) return;
    const target = prey;
    const here = cellDistance(f, target);
    const step = cellNeighbors(field, f)
      .filter((cell) => cellDistance(cell, target) < here && isFree(cell, "defense"))
      .sort((a, b) => cellDistance(a, target) - cellDistance(b, target))[0];
    if (step === undefined) return;
    f.x = step.x;
    f.y = step.y;
    f.moveWait = stepInto(f, step, tick);
    f.action = "move";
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

  const execute = (kind: BattleOrderKind, tick: number, shots: Shot[]): void => {
    if (kind === "volley") {
      for (const f of fighters) {
        if (f.c.side !== "defense" || !onField(f) || !RANGED_ROLES.has(f.c.role)) continue;
        const target = targetOf(f);
        if (target !== null) strike(f, target, tick, shots, VOLLEY_ACCURACY);
      }
    }
    if (kind === "militia") {
      militiaCalled = true;
      for (const f of fighters) {
        if (!f.c.reserve || f.down || f.post === null) continue;
        f.arrives = tick;
        f.leaves = tick + MILITIA_TICKS;
      }
    }
    if (kind === "charge") chargeUntil = tick + CHARGE_TICKS;
  };

  const alive = (side: BattleSide): number =>
    fighters.filter((f) => f.c.side === side && !f.down && f.arrives !== NEVER).length;

  const finish = (winner: BattleSide, end: BattleResult["end"], ticks: number): Simulation => ({
    result: {
      winner,
      end,
      ticks,
      militiaCalled,
      fighters: fighters.map((f) => ({ id: f.c.id, hp: f.hp, down: f.down, knockouts: f.knockouts, fought: f.fought || f.x >= 0 }))
    },
    frames,
    orders: done
  });

  const onFieldCount = (side: BattleSide, test: (f: Fighter) => boolean = () => true): number =>
    fighters.filter((f) => f.c.side === side && onField(f) && test(f)).length;

  /**
   * O computador no comando de um lado: a defesa dá a salva quando metade dos atiradores
   * tem alvo e chama a milícia quando há mais atacantes em campo que defensores.
   * O ataque não usa habilidades (carga e recuo ficam para quem joga).
   */
  const autoOrder = (kind: BattleOrderKind, tick: number): boolean => {
    if (!auto.has(ORDER_SIDE[kind]) || abilityStatus(setup, done, kind, tick).wait !== 0) return false;
    if (kind === "volley") {
      const shooters = onFieldCount("defense", (f) => RANGED_ROLES.has(f.c.role));
      const aiming = onFieldCount("defense", (f) => RANGED_ROLES.has(f.c.role) && targetOf(f) !== null);
      return shooters > 0 && aiming * 2 >= shooters;
    }
    if (kind === "militia") return onFieldCount("attack") > onFieldCount("defense");
    return false;
  };

  for (let tick = 0; tick < MAX_TICKS; tick++) {
    const shots: Shot[] = [];
    const executed: BattleOrderKind[] = [];
    const due: BattleOrderKind[] = plan.filter((o) => o.tick === tick).map((o) => o.kind);
    for (const kind of AUTO_KINDS) if (!due.includes(kind) && autoOrder(kind, tick)) due.push(kind);
    for (const kind of due) {
      // Ordem dada que o computador já usou neste lado fica sem efeito.
      if (abilityStatus(setup, done, kind, tick).wait !== 0) continue;
      done.push({ tick, kind });
      executed.push(kind);
      if (kind === "retreat") return finish("defense", "retreat", tick);
      execute(kind, tick, shots);
    }

    for (const f of fighters) {
      if (f.down) continue;
      // A milícia volta ao trabalho quando acaba o tempo dela.
      if (tick >= f.leaves && f.x >= 0) {
        f.x = -1;
        f.y = -1;
        f.arrives = NEVER;
        continue;
      }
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
      if (f.c.side === "attack") advance(f, tick, shots);
      else sortie(f, tick);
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
    // A defesa só cai quando não sobra ninguém — nem a emboscada que ainda vai chegar.
    if (alive("defense") === 0) return finish("attack", "routed", tick + 1);
  }
  return finish("defense", "time", MAX_TICKS);
};
