/**
 * Aprender com o trabalho: quem colhe o mesmo bem por vários turnos pode virar
 * especialista nele; condenados e servos ganham a liberdade cumprindo serviço.
 */
import { hashToUnit, idNumber } from "./rng.ts";
import type { GameEvent, GameState, PlayerId, Unit, UnitOrigin } from "./types.ts";

/** Turnos seguidos no mesmo ofício antes de poder aprendê-lo. */
export const LEARN_AFTER = 8;
/** Chance por turno, depois disso, de virar especialista. */
export const LEARN_CHANCE = 0.25;
/** Turnos de serviço até subir um degrau: condenado → servo → livre. */
export const SERVICE_TURNS: Readonly<Record<UnitOrigin, number | null>> = {
  convict: 10,
  servant: 12,
  free: null,
  convert: null
};
const NEXT_ORIGIN: Readonly<Record<UnitOrigin, UnitOrigin>> = {
  convict: "servant",
  servant: "free",
  free: "free",
  convert: "convert"
};

const train = (state: GameState, unit: Unit, events: GameEvent[]): Unit => {
  if (unit.work === null) return unit;
  let next = unit;

  // Prática: só no campo, onde o ofício dobra a colheita.
  const job = unit.work.job;
  if (job.kind === "tile") {
    const turns = unit.practice?.good === job.good ? unit.practice.turns + 1 : 1;
    next = { ...next, practice: { good: job.good, turns } };
    const lucky = hashToUnit(state.seed, state.turn, idNumber(unit.id), turns, job.good.length) < LEARN_CHANCE;
    if (unit.skill === null && turns >= LEARN_AFTER && lucky) {
      next = { ...next, skill: job.good };
      events.push({ kind: "skillLearned", unitId: unit.id, good: job.good });
    }
  }

  // Serviço: qualquer trabalho na colônia conta.
  const needed = SERVICE_TURNS[unit.origin];
  if (needed === null) return next;
  const service = unit.service + 1;
  if (service < needed) return { ...next, service };
  const origin = NEXT_ORIGIN[unit.origin];
  events.push({ kind: "promoted", unitId: unit.id, origin });
  return { ...next, origin, service: 0 };
};

/** Um turno de aprendizado para os colonos do jogador que estão trabalhando. */
export const runTraining = (state: GameState, owner: PlayerId): { state: GameState; events: GameEvent[] } => {
  const events: GameEvent[] = [];
  const units = state.units.map((unit) => (unit.owner === owner ? train(state, unit, events) : unit));
  return { state: { ...state, units }, events };
};
