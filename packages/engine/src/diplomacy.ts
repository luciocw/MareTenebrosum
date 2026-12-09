/**
 * Relações entre as potências europeias: paz ou guerra, e a tensão que
 * leva de uma à outra.
 */
import { addAmounts, amountOf, goodAmount, type Good } from "./economy.ts";
import { hasEffect } from "./fathers.ts";
import { revealForPlayer } from "./fog.ts";
import { chebyshevDistance } from "./map.ts";
import { bidPrice } from "./market.ts";
import { hashToUnit, idNumber } from "./rng.ts";
import type { Colony, GameEvent, GameState, PlayerId, Position, Relation } from "./types.ts";
import { findUnit, replaceUnit } from "./units.ts";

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
  players.flatMap((a, i) => players.slice(i + 1).map((b) => ({ a, b, stance: "peace" as const, tension: 10, since: 1, treaty: null })));

export type DiplomacyError =
  | "no-relation"
  | "already-at-war"
  | "already-at-peace"
  | "refused"
  | "not-enough-gold"
  | "has-embassy"
  | "no-demand"
  | "not-adjacent"
  | "not-at-peace"
  | "no-goods"
  | "no-buyer"
  | "has-treaty"
  | "no-treaty";

export type DiplomacyResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: DiplomacyError };

export const declareWar = (state: GameState, by: PlayerId, against: PlayerId): DiplomacyResult => {
  const relation = relationOf(state, by, against);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.stance === "war") return { ok: false, error: "already-at-war" };
  return {
    ok: true,
    state: updateRelation(state, by, against, (r) => ({
      ...r,
      stance: "war",
      since: state.turn,
      tension: Math.max(r.tension, WAR_TENSION),
      treaty: null
    }))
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

/** Raio em volta das colônias de cada signatário onde o outro não funda colônias. */
export const TREATY_RADIUS = 3;
/** Quanto a tensão cai ao assinar o tratado. */
export const TREATY_RELIEF = 15;
/** Quanto a tensão sobe quando alguém quebra o tratado (fundando na zona do outro). */
export const TREATY_BREACH = 40;
/** Romper o tratado formalmente também irrita, mas menos. */
export const TREATY_RENOUNCE = 10;

/** Tratado de fronteira: aceito em paz, com a tensão abaixo do limite da paz. */
export const proposeTreaty = (state: GameState, by: PlayerId, to: PlayerId): DiplomacyResult => {
  const relation = relationOf(state, by, to);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.stance === "war") return { ok: false, error: "not-at-peace" };
  if (relation.treaty !== null) return { ok: false, error: "has-treaty" };
  if (relation.tension >= PEACE_TENSION) return { ok: false, error: "refused" };
  return {
    ok: true,
    state: updateRelation(state, by, to, (r) => ({ ...r, treaty: state.turn, tension: Math.max(0, r.tension - TREATY_RELIEF) }))
  };
};

/** Romper o tratado formalmente. */
export const renounceTreaty = (state: GameState, by: PlayerId, to: PlayerId): DiplomacyResult => {
  const relation = relationOf(state, by, to);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.treaty === null) return { ok: false, error: "no-treaty" };
  return { ok: true, state: raiseTension(updateRelation(state, by, to, (r) => ({ ...r, treaty: null })), by, to, TREATY_RENOUNCE) };
};

/** Potência com quem há tratado e cuja zona inclui esta posição (fundar aqui quebra o tratado). */
export const treatyPartnerAt = (state: GameState, owner: PlayerId, position: Position): PlayerId | null => {
  const partner = state.colonies.find(
    (c) =>
      c.owner !== owner &&
      chebyshevDistance(c.position, position) <= TREATY_RADIUS &&
      (relationOf(state, owner, c.owner)?.treaty ?? null) !== null
  );
  return partner?.owner ?? null;
};

/** Fundar na zona do outro quebra o tratado: ele acaba e a tensão dispara. */
export const breakTreaty = (state: GameState, by: PlayerId, against: PlayerId): GameState =>
  raiseTension(updateRelation(state, by, against, (r) => ({ ...r, treaty: null })), by, against, TREATY_BREACH);

/** Custo de abrir uma embaixada. */
export const EMBASSY_PRICE = 500;
/** Cada 20 de ouro dado de presente baixa 1 ponto de tensão. */
export const GOLD_PER_TENSION = 20;
/** Preço pago por colônias rivais, em relação ao lance da Europa (sem imposto). */
export const RIVAL_TRADE_RATE = 0.8;
/** Bens vendidos de uma vez a uma colônia rival. */
export const RIVAL_TRADE_AMOUNT = 100;
/** Chance por turno de um rival tenso pedir ouro. */
export const DEMAND_CHANCE = 0.08;

/** Embaixada: revela as colônias do rival e mostra o tesouro dele. */
export const openEmbassy = (state: GameState, by: PlayerId, rivalId: PlayerId): DiplomacyResult => {
  if (relationOf(state, by, rivalId) === null) return { ok: false, error: "no-relation" };
  const player = state.players.find((p) => p.id === by);
  if (player === undefined) return { ok: false, error: "no-relation" };
  if (player.embassies.includes(rivalId)) return { ok: false, error: "has-embassy" };
  if (player.gold < EMBASSY_PRICE) return { ok: false, error: "not-enough-gold" };
  let current: GameState = {
    ...state,
    players: state.players.map((p) => (p.id === by ? { ...p, gold: p.gold - EMBASSY_PRICE, embassies: [...p.embassies, rivalId] } : p))
  };
  for (const colony of state.colonies.filter((c) => c.owner === rivalId)) current = revealForPlayer(current, by, colony.position, 2);
  return { ok: true, state: current };
};

/** Presente em ouro a um rival: a tensão baixa na proporção do valor. */
export const sendGold = (state: GameState, by: PlayerId, rivalId: PlayerId, gold: number): DiplomacyResult => {
  if (relationOf(state, by, rivalId) === null) return { ok: false, error: "no-relation" };
  const player = state.players.find((p) => p.id === by);
  if (player === undefined || player.gold < gold || gold <= 0) return { ok: false, error: "not-enough-gold" };
  const paid: GameState = {
    ...state,
    players: state.players.map((p) => {
      if (p.id === by) return { ...p, gold: p.gold - gold };
      if (p.id === rivalId) return { ...p, gold: p.gold + gold };
      return p;
    })
  };
  return { ok: true, state: raiseTension(paid, by, rivalId, -Math.floor(gold / GOLD_PER_TENSION)) };
};

/** Responde ao pedido de ouro de um rival: pagar acalma; recusar irrita. */
export const answerRivalDemand = (state: GameState, playerId: PlayerId, accept: boolean): DiplomacyResult => {
  const player = state.players.find((p) => p.id === playerId);
  const demand = player?.rivalDemand ?? null;
  if (player === undefined || demand === null) return { ok: false, error: "no-demand" };
  const cleared: GameState = { ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, rivalDemand: null } : p)) };
  if (!accept || player.gold < demand.gold) return { ok: true, state: raiseTension(cleared, playerId, demand.from, 15) };
  const paid = sendGold(cleared, playerId, demand.from, demand.gold);
  if (!paid.ok) return paid;
  return { ok: true, state: raiseTension(paid.state, playerId, demand.from, -10) };
};

/** Vende bens a uma colônia rival vizinha, em tempo de paz: sem imposto, a 80% do preço europeu. */
export const sellToRivalColony = (state: GameState, unitId: string, colonyId: string, good: Good): DiplomacyResult => {
  const unit = findUnit(state, unitId);
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (unit === null || colony === undefined || unit.owner !== state.currentPlayerId) return { ok: false, error: "no-relation" };
  if (unit.europe !== null || chebyshevDistance(unit.position, colony.position) > 1) return { ok: false, error: "not-adjacent" };
  const relation = relationOf(state, unit.owner, colony.owner);
  if (relation === null) return { ok: false, error: "no-relation" };
  if (relation.stance !== "peace") return { ok: false, error: "not-at-peace" };
  const seller = state.players.find((p) => p.id === unit.owner);
  const buyer = state.players.find((p) => p.id === colony.owner);
  if (seller === undefined || buyer === undefined) return { ok: false, error: "no-relation" };
  const price = rivalBid(state, colony, good, seller.id);
  const affordable = Math.floor(buyer.gold / price);
  const amount = Math.min(RIVAL_TRADE_AMOUNT, amountOf(unit.goods, good), affordable);
  if (amountOf(unit.goods, good) <= 0) return { ok: false, error: "no-goods" };
  if (amount <= 0) return { ok: false, error: "no-buyer" };
  const gold = amount * price;
  const traded: GameState = {
    ...replaceUnit(state, unit.id, (u) => ({ ...u, goods: addAmounts(u.goods, goodAmount(good, -amount)) })),
    players: state.players.map((p) => {
      if (p.id === seller.id) return { ...p, gold: p.gold + gold };
      if (p.id === buyer.id) return { ...p, gold: p.gold - gold };
      return p;
    }),
    colonies: state.colonies.map((c) => (c.id === colony.id ? { ...c, storage: addAmounts(c.storage, goodAmount(good, amount)) } : c))
  };
  return { ok: true, state: raiseTension(traded, seller.id, buyer.id, -2) };
};

/**
 * Quanto uma colônia rival paga por um bem: cada porto tem gosto próprio (de 0,7 a 1,4
 * do preço) e paga mais pelo que tem pouco no armazém, menos pelo que já sobra.
 */
export const rivalBid = (state: GameState, colony: Colony, good: Good, sellerId: PlayerId): number => {
  const seller = state.players.find((p) => p.id === sellerId);
  const base = seller === undefined ? 1 : bidPrice(seller.market, good);
  const taste = 0.7 + hashToUnit(state.seed, idNumber(colony.id), good.length, good.charCodeAt(0)) * 0.7;
  const stock = amountOf(colony.storage, good);
  const scarcity = stock < 30 ? 1.2 : stock > 150 ? 0.7 : 1;
  return Math.max(1, Math.round(base * RIVAL_TRADE_RATE * taste * scarcity));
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
export const runDiplomacy = (state: GameState): { state: GameState; events: GameEvent[] } =>
  // Cada jogador humano (dois, no modo de dois jogadores) tem a sua relação com cada rival.
  state.players
    .filter((p) => !p.ai && !p.crown)
    .reduce<{ state: GameState; events: GameEvent[] }>(
      (acc, human) => {
        const next = diplomacyFor(acc.state, human.id);
        return { state: next.state, events: [...acc.events, ...next.events] };
      },
      { state, events: [] }
    );

const diplomacyFor = (state: GameState, humanId: PlayerId): { state: GameState; events: GameEvent[] } => {
  const human = state.players.find((p) => p.id === humanId);
  if (human === undefined) return { state, events: [] };
  let current = state;
  const events: GameEvent[] = [];

  for (const rival of state.players.filter((p) => p.ai && !p.crown)) {
    const relation = relationOf(current, human.id, rival.id);
    if (relation === null) continue;
    // Com tratado, a fronteira está acertada: o atrito cai pela metade.
    const friction = Math.floor(borderFriction(current, human.id, rival.id) / (relation.treaty === null ? 1 : 2));
    // Franklin no conselho: a diplomacia acalma os ânimos mais depressa.
    const calm = hasEffect(human, "diplomacy") ? 2 : 1;
    current = raiseTension(current, human.id, rival.id, friction * 2 - calm);
    const updated = relationOf(current, human.id, rival.id);
    if (updated === null) continue;

    // Rival tenso, mas ainda em paz, às vezes pede ouro para esquecer as rusgas.
    const pending = current.players.find((p) => p.id === human.id)?.rivalDemand ?? null;
    if (
      updated.stance === "peace" &&
      updated.tension >= PEACE_TENSION &&
      updated.tension < WAR_TENSION &&
      pending === null &&
      hashToUnit(current.seed, current.turn, rival.id.length, 61) < DEMAND_CHANCE
    ) {
      const gold = 100 + Math.floor(hashToUnit(current.seed, current.turn, 62) * 4) * 50;
      current = { ...current, players: current.players.map((p) => (p.id === human.id ? { ...p, rivalDemand: { from: rival.id, gold } } : p)) };
      events.push({ kind: "rivalDemand", from: rival.id, gold });
    }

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
