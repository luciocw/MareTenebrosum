/**
 * Aprender com o trabalho: quem colhe o mesmo bem por vários turnos pode virar
 * especialista nele; condenados e servos ganham a liberdade cumprindo serviço.
 */
import { BUILDING_INFO, GOODS, type Good } from "./economy.ts";
import { hashToUnit, idNumber } from "./rng.ts";
import type { GameEvent, GameState, Job, PlayerId, Unit, UnitOrigin } from "./types.ts";

const isGood = (value: string): value is Good => GOODS.some((good) => good === value);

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

/** O bem que este trabalho ensina: o do campo, ou o que a oficina fabrica. */
const practicedGood = (job: Job): Good | null => {
  if (job.kind === "tile") return job.good;
  const output = BUILDING_INFO[job.building].output;
  return output !== null && isGood(output) ? output : null;
};

const train = (state: GameState, unit: Unit, events: GameEvent[]): Unit => {
  if (unit.work === null) return unit;
  let next = unit;

  // Prática: no campo e nas oficinas, onde o ofício dobra o rendimento.
  const good = practicedGood(unit.work.job);
  if (good !== null) {
    const turns = unit.practice?.good === good ? unit.practice.turns + 1 : 1;
    next = { ...next, practice: { good, turns } };
    const lucky = hashToUnit(state.seed, state.turn, idNumber(unit.id), turns, good.length) < LEARN_CHANCE;
    if (unit.skill === null && turns >= LEARN_AFTER && lucky) {
      next = { ...next, skill: good };
      events.push({ kind: "skillLearned", unitId: unit.id, good });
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

/** Turnos de aula para a escola formar alguém. */
export const TEACH_TURNS = 6;

/**
 * Escola: com um especialista dando aulas, a cada TEACH_TURNS turnos um colono
 * da colônia sobe um degrau. Condenado vira servo, servo vira livre, e um
 * colono livre sem ofício aprende o ofício do professor.
 */
const runSchools = (state: GameState, owner: PlayerId, events: GameEvent[]): GameState => {
  let current = state;
  for (const colony of state.colonies.filter((c) => c.owner === owner && (c.buildings.schoolhouse ?? 0) > 0)) {
    const workers = current.units.filter((u) => u.work?.colonyId === colony.id);
    const teacher = workers.find((u) => u.work?.job.kind === "building" && u.work.job.building === "schoolhouse" && u.skill !== null);
    if (teacher === undefined || teacher.skill === null) continue;
    const lessons = colony.lessons + 1;
    if (lessons < TEACH_TURNS) {
      current = { ...current, colonies: current.colonies.map((c) => (c.id === colony.id ? { ...c, lessons } : c)) };
      continue;
    }
    const students = workers.filter((u) => u.id !== teacher.id);
    const student =
      students.find((u) => u.origin === "convict") ?? students.find((u) => u.origin === "servant") ?? students.find((u) => u.origin === "free" && u.skill === null);
    current = { ...current, colonies: current.colonies.map((c) => (c.id === colony.id ? { ...c, lessons: student === undefined ? lessons : 0 } : c)) };
    if (student === undefined) continue;
    const skill = teacher.skill;
    const change = student.origin === "convict" ? "pardoned" : student.origin === "servant" ? "freed" : "skill";
    current = {
      ...current,
      units: current.units.map((u) => {
        if (u.id !== student.id) return u;
        if (change === "pardoned") return { ...u, origin: "servant", service: 0 };
        if (change === "freed") return { ...u, origin: "free", service: 0 };
        return { ...u, skill };
      })
    };
    events.push({ kind: "taught", colonyId: colony.id, unitId: student.id, change, good: change === "skill" ? skill : null });
  }
  return current;
};

/** Um turno de aprendizado para os colonos do jogador que estão trabalhando, e das escolas. */
export const runTraining = (state: GameState, owner: PlayerId): { state: GameState; events: GameEvent[] } => {
  const events: GameEvent[] = [];
  const units = state.units.map((unit) => (unit.owner === owner ? train(state, unit, events) : unit));
  return { state: runSchools({ ...state, units }, owner, events), events };
};
