/**
 * Monta a batalha a partir do mapa (quem luta e o campo) e faz o posicionamento automático.
 */
import { colonyAt, workersOf } from "../colony.ts";
import { BELLS_PER_REBEL, buildingLevel } from "../economy.ts";
import { hasEffect } from "../fathers.ts";
import { isAdjacent, samePosition, tileIndex } from "../map.ts";
import { hasAllyNear } from "../natives.ts";
import { hashInt, idNumber } from "../rng.ts";
import { hasNationBonus, type UnitKind } from "../rules.ts";
import type { Colony, GameState, Player, Position, Unit } from "../types.ts";
import { buildField, cellAt, cellDistance, cellIndex, distanceToCenter } from "./field.ts";
import {
  type AttackerPlacement,
  type BattlePlacement,
  type BattleRole,
  type BattleSetup,
  type BattleSide,
  type Combatant,
  type DefenderPlacement,
  AMBUSH_DELAY,
  AMBUSH_WARRIORS,
  MAX_PER_SIDE,
  TOWN_ROW,
  WALL_ROW
} from "./types.ts";

interface Stats {
  readonly hp: number;
  readonly damage: number;
  readonly accuracy: number;
  readonly range: number;
  readonly reload: number;
  readonly step: number;
}

/** Números de partida de cada papel (passos = décimos de segundo). */
export const ROLE_STATS: Readonly<Record<BattleRole, Stats>> = {
  musket: { hp: 100, damage: 25, accuracy: 55, range: 3, reload: 40, step: 14 },
  regular: { hp: 110, damage: 25, accuracy: 62, range: 3, reload: 36, step: 14 },
  militia: { hp: 60, damage: 15, accuracy: 50, range: 1, reload: 18, step: 14 },
  rider: { hp: 80, damage: 20, accuracy: 55, range: 1, reload: 18, step: 7 },
  artillery: { hp: 90, damage: 40, accuracy: 45, range: 4, reload: 70, step: 22 },
  warrior: { hp: 70, damage: 20, accuracy: 55, range: 1, reload: 16, step: 9 }
};

/** Rebeldia (%) a partir da qual, depois da declaração, os colonos lutam desde o início. */
export const UPRISING_PERCENT = 50;

/** Veteranos acertam mais. */
export const VETERAN_ACCURACY = 10;
/** Fortificado, o defensor aguenta 50% a mais. */
export const FORTIFIED_HP_PERCENT = 150;

/** Unidades que atacam colônias em batalha. */
export const ASSAULT_KINDS: readonly UnitKind[] = ["soldier", "artillery"];

/** Soldados de um jogador que podem entrar no ataque a esta colônia (vizinhos, livres e com movimento). */
export const availableAttackers = (state: GameState, owner: string, colony: Colony): Unit[] =>
  state.units.filter(
    (u) =>
      u.owner === owner &&
      ASSAULT_KINDS.includes(u.kind) &&
      u.europe === null &&
      u.carriedBy === null &&
      u.work === null &&
      u.movesLeft > 0 &&
      isAdjacent(u.position, colony.position)
  );

/** Quem defende de pé na colônia (soldados, batedores e colonos sem trabalho). */
export const standingDefenders = (state: GameState, colony: Colony): Unit[] =>
  state.units.filter(
    (u) =>
      u.owner === colony.owner &&
      u.europe === null &&
      u.carriedBy === null &&
      u.work === null &&
      (u.kind === "soldier" || u.kind === "artillery" || u.kind === "scout" || u.kind === "colonist") &&
      samePosition(u.position, colony.position)
  );

/** Batalha "grande": a partir de tantas unidades em campo desde o início, somando os dois lados. */
export const BIG_BATTLE_UNITS = 6;

export const isBigBattle = (setup: BattleSetup): boolean =>
  setup.combatants.filter((c) => !c.reserve && c.delay === 0).length >= BIG_BATTLE_UNITS;

/** Ataques com pelo menos BATTLE_MIN_UNITS unidades no total viram batalha. */
export const battleSize = (attackers: readonly Unit[], state: GameState, colony: Colony): number =>
  attackers.length + standingDefenders(state, colony).length;

const percent = (value: number, pct: number): number => Math.trunc((value * pct) / 100);

/** Rebeldia da colônia em % (só conta depois da declaração). */
const rebelPercent = (state: GameState, colony: Colony, player: Player | undefined): number => {
  const workers = workersOf(state, colony.id).length;
  if (player?.independence !== "declared" || workers === 0) return 0;
  return Math.min(100, Math.floor((colony.liberty * 100) / (workers * BELLS_PER_REBEL)));
};

const roleOf = (unit: Unit, player: Player | undefined): BattleRole => {
  if (unit.kind === "scout") return "rider";
  if (unit.kind === "colonist") return "militia";
  if (unit.kind === "artillery") return "artillery";
  return player?.crown === true ? "regular" : "musket";
};

const combatant = (
  id: string,
  unit: Unit | null,
  side: BattleSide,
  role: BattleRole,
  mods: { readonly hpPct: number; readonly damagePct: number; readonly reserve: boolean; readonly delay?: number }
): Combatant => {
  const base = ROLE_STATS[role];
  const veteran = unit?.veteran === true ? VETERAN_ACCURACY : 0;
  return {
    id,
    unitId: unit?.id ?? null,
    side,
    role,
    hp: percent(base.hp, mods.hpPct),
    damage: percent(base.damage, mods.damagePct),
    accuracy: Math.min(95, base.accuracy + veteran),
    range: base.range,
    reload: base.reload,
    step: base.step,
    splash: role === "artillery",
    reserve: mods.reserve,
    delay: mods.delay ?? 0
  };
};

/**
 * Monta a batalha: o campo gerado do mapa, os atacantes (vizinhos à colônia) e os defensores.
 * Sem ninguém armado na colônia, os colonos que trabalham nela defendem como milícia.
 * Os colonos de uma colônia com defesa armada ficam de reserva (a milícia pode ser chamada).
 */
export const setupBattle = (state: GameState, attackerIds: readonly string[], colonyId: string): BattleSetup | null => {
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined) return null;
  const attackers = attackerIds
    .map((id) => state.units.find((u) => u.id === id))
    .filter((u): u is Unit => u !== undefined)
    .slice(0, MAX_PER_SIDE);
  const lead = attackers[0];
  if (lead === undefined) return null;
  const attackerPlayer = state.players.find((p) => p.id === lead.owner);
  const defenderPlayer = state.players.find((p) => p.id === colony.owner);

  // Nações guerreiras atacam mais forte (os regulares do Rei já são tropas melhores).
  const warlike = hasNationBonus(attackerPlayer?.nation, "conquest") || hasNationBonus(attackerPlayer?.nation, "raider");
  const attackDamage = 100 + (warlike ? 25 : 0);
  // A rebeldia fortalece a defesa; com metade ou mais de rebeldes, o povo se levanta.
  const rebels = rebelPercent(state, colony, defenderPlayer);
  const defenseDamage = 100 + Math.floor(rebels / 2);
  const uprising = rebels >= UPRISING_PERCENT;
  // Uma aldeia aliada por perto manda guerreiros que emboscam na mata no meio da batalha.
  const ambush = hasAllyNear(state, colony) ? AMBUSH_WARRIORS : 0;
  // Com o personagem da milícia, colonos lutam quase como soldados.
  const militiaPct = hasEffect(defenderPlayer, "militia") ? 160 : 100;

  const standing = standingDefenders(state, colony).slice(0, MAX_PER_SIDE);
  const armed = standing.some((u) => u.kind !== "colonist");
  const room = Math.max(0, MAX_PER_SIDE - standing.length);
  const workers = workersOf(state, colony.id).slice(0, armed || uprising ? room : Math.min(room, 4));

  const combatants: Combatant[] = [
    ...attackers.map((u, i) =>
      combatant(`a${i + 1}`, u, "attack", roleOf(u, attackerPlayer), { hpPct: 100, damagePct: attackDamage, reserve: false })
    ),
    ...standing.map((u, i) => {
      const role = roleOf(u, defenderPlayer);
      return combatant(`d${i + 1}`, u, "defense", role, {
        hpPct: Math.trunc(((u.fortified ? FORTIFIED_HP_PERCENT : 100) * (role === "militia" ? militiaPct : 100)) / 100),
        damagePct: Math.trunc((defenseDamage * (role === "militia" ? militiaPct : 100)) / 100),
        reserve: false
      });
    }),
    ...workers.map((u, i) =>
      combatant(`m${i + 1}`, u, "defense", "militia", { hpPct: militiaPct, damagePct: Math.trunc((defenseDamage * militiaPct) / 100), reserve: armed && !uprising })
    ),
    ...Array.from({ length: ambush }, (_, i) =>
      combatant(`w${i + 1}`, null, "defense", "warrior", { hpPct: 100, damagePct: 100, reserve: false, delay: AMBUSH_DELAY })
    )
  ];

  const stockade = buildingLevel(colony.buildings, "stockade") > 0;
  const seed = hashInt(state.seed, state.turn, tileIndex(state.map, colony.position), state.nextUnitId, idNumber(lead.id));
  return {
    colonyId: colony.id,
    attacker: lead.owner,
    defender: colony.owner,
    field: buildField(state, colony.position, lead.position, stockade),
    combatants,
    seed
  };
};

/** Casas onde um defensor pode ficar: a milícia só perto do centro. */
export const defenderCells = (setup: BattleSetup, role: BattleRole): Position[] => {
  const { field } = setup;
  const minRow = role === "militia" ? TOWN_ROW : WALL_ROW - 2;
  const cells: Position[] = [];
  for (let y = minRow; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      const kind = cellAt(field, { x, y });
      if (kind === null || kind === "water" || kind === "wall" || kind === "gate") continue;
      if (x === field.center.x && y === field.center.y) continue;
      cells.push({ x, y });
    }
  }
  return cells;
};

/** Defensores que o jogador posiciona (os aliados da emboscada chegam sozinhos). */
export const placeableDefenders = (setup: BattleSetup): Combatant[] =>
  setup.combatants.filter((c) => c.side === "defense" && c.role !== "warrior");

/** Casas da emboscada: mata dos lados primeiro, depois as bordas do meio do campo. */
export const ambushCells = (setup: BattleSetup): Position[] => {
  const { field } = setup;
  const cells: Position[] = [];
  for (let y = 2; y < WALL_ROW; y++) {
    for (let x = 0; x < field.width; x++) {
      const kind = cellAt(field, { x, y });
      if (kind === "forest" || ((x === 0 || x === field.width - 1) && kind !== "water" && kind !== null)) cells.push({ x, y });
    }
  }
  return cells.sort((a, b) => Number(cellAt(field, b) === "forest") - Number(cellAt(field, a) === "forest") || b.y - a.y || a.x - b.x);
};

/** Confere um posicionamento da defesa: casas permitidas e sem repetir. */
export const isValidDefense = (setup: BattleSetup, defense: readonly DefenderPlacement[]): boolean => {
  const used = new Set<number>();
  const ids = new Set<string>();
  for (const spot of defense) {
    if (ids.has(spot.id)) return false;
    ids.add(spot.id);
    const fighter = placeableDefenders(setup).find((c) => c.id === spot.id);
    if (fighter === undefined) return false;
    const allowed = defenderCells(setup, fighter.role).some((c) => c.x === spot.cell.x && c.y === spot.cell.y);
    const index = cellIndex(setup.field, spot.cell);
    if (!allowed || used.has(index)) return false;
    used.add(index);
  }
  return true;
};

/**
 * Posição automática da defesa: mosquetes logo atrás da paliçada (ou na frente da vila),
 * o mais perto possível do caminho do inimigo; corpo a corpo e milícia junto ao centro.
 */
const autoDefense = (setup: BattleSetup, fixed: readonly DefenderPlacement[] = []): DefenderPlacement[] => {
  const { field } = setup;
  const distance = distanceToCenter(field);
  const used = new Set<number>(fixed.map((p) => cellIndex(field, p.cell)));
  const defenders = placeableDefenders(setup).filter((c) => !fixed.some((p) => p.id === c.id));
  const ranged = defenders.filter((c) => c.range > 1);
  const close = defenders.filter((c) => c.range <= 1);
  const frontRow = field.gateHp > 0 ? WALL_ROW + 1 : TOWN_ROW;
  const pick = (c: Combatant, score: (cell: Position) => number): DefenderPlacement | null => {
    const best = defenderCells(setup, c.role)
      .filter((cell) => !used.has(cellIndex(field, cell)))
      .sort((a, b) => score(a) - score(b) || a.y - b.y || a.x - b.x)[0];
    if (best === undefined) return null;
    used.add(cellIndex(field, best));
    return { id: c.id, cell: best };
  };
  const placed: DefenderPlacement[] = [...fixed];
  for (const c of ranged) {
    const spot = pick(c, (cell) => Math.abs(cell.y - frontRow) * 10 + Math.abs(cell.x - field.center.x));
    if (spot !== null) placed.push(spot);
  }
  for (const c of close) {
    const spot = pick(c, (cell) => (distance[cellIndex(field, cell)] ?? 99) * 10 + cellDistance(cell, field.center));
    if (spot !== null) placed.push(spot);
  }
  return placed;
};

/** Completa a defesa escolhida: quem ficou sem lugar recebe um automaticamente (sem mexer nos outros). */
export const completeDefense = (setup: BattleSetup, chosen: readonly DefenderPlacement[]): DefenderPlacement[] => autoDefense(setup, chosen);

/** Posição automática do ataque: divide as tropas entre as entradas, todas na primeira onda. */
const autoAttack = (setup: BattleSetup): AttackerPlacement[] => {
  const count = Math.max(1, setup.field.entries.length);
  const middle = Math.floor(count / 2);
  return setup.combatants
    .filter((c) => c.side === "attack")
    .map((c, i) => ({ id: c.id, entry: count === 3 ? [middle, 0, 2][i % 3] ?? middle : i % count, wave: 0 }));
};

/** Posicionamento automático de um lado (ou dos dois, mantendo o que já foi escolhido do outro). */
export const autoPlace = (setup: BattleSetup, side: BattleSide | "both", base: BattlePlacement = { defense: [], attack: [] }): BattlePlacement => ({
  defense: side === "attack" ? base.defense : autoDefense(setup),
  attack: side === "defense" ? base.attack : autoAttack(setup)
});

/** Colônia do alvo de um ataque, se for de outro dono. */
export const enemyColonyAt = (state: GameState, position: Position, owner: string): Colony | null => {
  const colony = colonyAt(state, position);
  return colony !== null && colony.owner !== owner ? colony : null;
};
