/**
 * Relações entre as potências europeias: paz ou guerra, e a tensão que
 * leva de uma à outra.
 */
import { hasEffect } from "./fathers.ts";
import { chebyshevDistance } from "./map.ts";
import type { GameEvent, GameState, PlayerId, Relation } from "./types.ts";

/** Tensão a partir da qual a IA declara guerra. */
export const WAR_TENSION = 70;
/** Tensão abaixo da qual a paz é aceita. */
export const PEACE_TENSION = 50;
/** Guerras duram pelo menos isto antes de a IA aceitar paz. */
export const MIN_WAR_TURNS = 6;
/** Distância em que colônias vizinhas geram atrito. */
export const BORDER_RANGE = 4;

const samePair = (relation: Relation, a: PlayerId, b: PlayerId): boolean =>
  (relation.a === a && relation.b === b) || (relation.a === b && relation.b === a);

export const relationOf = (state: GameState, a: PlayerId, b: PlayerId): Relation | null =>
  state.diplomacy.find((relation) => samePair(relation, a, b)) ?? null;

export const atWar = (state: GameState, a: PlayerId, b: PlayerId): boolean =>
  a !== b && relationOf(state, a, b)?.stance === "war";

const updateRelation = (state: GameState, a: PlayerId, b: PlayerId, update: (relation: Relation) => Relation): GameState => ({
  ...state,
  diplomacy: state.diplomacy.map((relation) => (samePair(relation, a, b) ? update(relation) : relation))
});

/** Todas as relações começam em paz. */
export const initialDiplomacy = (players: readonly PlayerId[]): Relation[] =>
  players.flatMap((a, i) => players.slice(i + 1).map((b) => ({ a, b, stance: "peace" as const, tension: 10, since: 1 })));

export type DiplomacyError = "no-relation" | "already-at-war" | "already-at-peace" | "refused";

export type DiplomacyResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: DiplomacyError };

export const declareWar = (state: GameState, by: PlayerId, against: PlayerId): DiplomacyResult => {
  const relation = relationOf(state, by, against);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.stance === "war") return { ok: false, error: "already-at-war" };
  return {
    ok: true,
    state: updateRelation(state, by, against, (r) => ({ ...r, stance: "war", since: state.turn, tension: Math.max(r.tension, WAR_TENSION) }))
  };
};

/** Propor paz: aceita se a tensão baixou e a guerra já durou o bastante. */
export const proposePeace = (state: GameState, by: PlayerId, to: PlayerId): DiplomacyResult => {
  const relation = relationOf(state, by, to);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.stance === "peace") return { ok: false, error: "already-at-peace" };
  if (relation.tension >= PEACE_TENSION || state.turn - relation.since < MIN_WAR_TURNS) return { ok: false, error: "refused" };
  return { ok: true, state: updateRelation(state, by, to, (r) => ({ ...r, stance: "peace", since: state.turn, tension: 20 })) };
};

/** Soma atrito: colônias de um perto das colônias do outro. */
const borderFriction = (state: GameState, a: PlayerId, b: PlayerId): number => {
  const mine = state.colonies.filter((c) => c.owner === a);
  const theirs = state.colonies.filter((c) => c.owner === b);
  return mine.reduce((sum, colony) => sum + theirs.filter((other) => chebyshevDistance(colony.position, other.position) <= BORDER_RANGE).length, 0);
};

export const raiseTension = (state: GameState, a: PlayerId, b: PlayerId, amount: number): GameState =>
  updateRelation(state, a, b, (r) => ({ ...r, tension: Math.max(0, Math.min(100, r.tension + amount)) }));

/**
 * Um turno de diplomacia entre o jogador humano e a IA: fronteiras apertadas
 * aumentam a tensão; o tempo a acalma. A IA declara guerra quando passa do
 * limite e aceita paz quando a guerra esfria.
 */
export const runDiplomacy = (state: GameState): { state: GameState; events: GameEvent[] } => {
  const human = state.players.find((p) => !p.ai);
  if (human === undefined) return { state, events: [] };
  let current = state;
  const events: GameEvent[] = [];

  for (const rival of state.players.filter((p) => p.ai && !p.crown)) {
    const relation = relationOf(current, human.id, rival.id);
    if (relation === null) continue;
    const friction = borderFriction(current, human.id, rival.id);
    // Franklin no conselho: a diplomacia acalma os ânimos mais depressa.
    const calm = hasEffect(human, "diplomacy") ? 2 : 1;
    current = raiseTension(current, human.id, rival.id, friction * 2 - calm);
    const updated = relationOf(current, human.id, rival.id);
    if (updated === null) continue;

    if (updated.stance === "peace" && updated.tension >= WAR_TENSION) {
      const war = declareWar(current, rival.id, human.id);
      if (war.ok) {
        current = war.state;
        events.push({ kind: "warDeclared", by: rival.id, against: human.id });
      }
    } else if (updated.stance === "war" && updated.tension < PEACE_TENSION - 20 && current.turn - updated.since >= MIN_WAR_TURNS) {
      current = updateRelation(current, human.id, rival.id, (r) => ({ ...r, stance: "peace", since: current.turn, tension: 20 }));
      events.push({ kind: "peaceSigned", with: rival.id });
    }
  }
  return { state: current, events };
};
