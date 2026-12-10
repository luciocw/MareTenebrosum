import { workersOf } from "./colony.ts";
import { BUILDING_INFO, BUILDINGS, buildingLevel } from "./economy.ts";
import { DECLARATION_THRESHOLD, nationRebelPercent, READINESS_READY, warReadiness } from "./independence.ts";
import type { GameState, PlayerId } from "./types.ts";

/** Os três atos da campanha: chegada, prosperidade e ruptura. */
export const ACTS = ["arrival", "prosperity", "rupture"] as const;
export type ActId = (typeof ACTS)[number];

export type ActGoalId = "colonies" | "colonists" | "buildings" | "council" | "rebels" | "readiness" | "declare";

export interface ActGoal {
  readonly id: ActGoalId;
  readonly current: number;
  readonly target: number;
  readonly done: boolean;
}

export interface ActProgress {
  readonly act: ActId;
  /** Posição do ato: 1, 2 ou 3. */
  readonly number: number;
  readonly goals: readonly ActGoal[];
  /** Todas as metas dos três atos cumpridas: a independência foi declarada. */
  readonly finished: boolean;
}

/** Metas de cada ato. Os alvos seguem o ritmo das simulações: ato 1 por volta do turno 30, ato 2 por volta do turno 100. */
export const ACT_TARGETS = {
  arrival: { colonies: 2, colonists: 5, buildings: 1 },
  prosperity: { colonies: 4, colonists: 16, council: 2, rebels: 25 },
  rupture: { rebels: DECLARATION_THRESHOLD, readiness: READINESS_READY, declare: 1 }
} as const;

const goal = (id: ActGoalId, current: number, target: number, forced = false): ActGoal => ({
  id,
  current: Math.min(current, target),
  target,
  done: forced || current >= target
});

/**
 * Em que ato o jogador está e o que falta para o próximo. Calculado só a partir da partida:
 * o ato atual é o primeiro que ainda tem meta aberta.
 */
export const actProgress = (state: GameState, playerId: PlayerId): ActProgress => {
  const player = state.players.find((p) => p.id === playerId);
  const colonies = state.colonies.filter((c) => c.owner === playerId);
  const colonists = colonies.reduce((sum, c) => sum + workersOf(state, c.id).length, 0);
  // Obras concluídas: níveis de prédio além dos que toda colônia já tem ao nascer.
  const built = colonies.reduce(
    (sum, c) => sum + BUILDINGS.reduce((inner, kind) => inner + Math.max(0, buildingLevel(c.buildings, kind) - BUILDING_INFO[kind].startLevel), 0),
    0
  );
  const rebels = nationRebelPercent(state, playerId);
  const declared = player !== undefined && player.independence !== "colony";

  const acts: Readonly<Record<ActId, readonly ActGoal[]>> = {
    arrival: [
      goal("colonies", colonies.length, ACT_TARGETS.arrival.colonies, declared),
      goal("colonists", colonists, ACT_TARGETS.arrival.colonists, declared),
      goal("buildings", built, ACT_TARGETS.arrival.buildings, declared)
    ],
    prosperity: [
      goal("colonies", colonies.length, ACT_TARGETS.prosperity.colonies, declared),
      goal("colonists", colonists, ACT_TARGETS.prosperity.colonists, declared),
      goal("council", player?.fathers.length ?? 0, ACT_TARGETS.prosperity.council, declared),
      goal("rebels", rebels, ACT_TARGETS.prosperity.rebels, declared)
    ],
    rupture: [
      goal("rebels", rebels, ACT_TARGETS.rupture.rebels, declared),
      goal("readiness", warReadiness(state, playerId).percent, ACT_TARGETS.rupture.readiness, declared),
      goal("declare", declared ? 1 : 0, ACT_TARGETS.rupture.declare)
    ]
  };
  const open = ACTS.find((act) => acts[act].some((g) => !g.done));
  const act = open ?? "rupture";
  return { act, number: ACTS.indexOf(act) + 1, goals: acts[act], finished: open === undefined };
};
