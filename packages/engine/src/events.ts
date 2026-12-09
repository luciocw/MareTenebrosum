/**
 * Cartas de evento: de tempos em tempos acontece algo que pede uma decisão,
 * com duas ou três escolhas e consequências. Uma carta por vez.
 */
import { isCoastal, workersOf } from "./colony.ts";
import { raiseTension } from "./diplomacy.ts";
import { addAmounts, amountOf, goodAmount, GOODS, type Good } from "./economy.ts";
import { isExplored, revealForPlayer } from "./fog.ts";
import { chebyshevDistance, isWaterAt, neighbors, terrainAt } from "./map.ts";
import { bidPrice } from "./market.ts";
import { ATTITUDE_FRIENDLY } from "./natives.ts";
import { hashToUnit } from "./rng.ts";
import { isFastPace, UNIT_INFO } from "./rules.ts";
import type { Colony, EventCardId, GameState, PendingEvent, Player, PlayerId } from "./types.ts";

/** Chance por turno de uma carta, depois do intervalo mínimo. */
export const EVENT_CHANCE = 0.25;
/** Turnos mínimos entre duas cartas. */
export const EVENT_GAP = 8;
/** Nenhuma carta nos primeiros turnos. */
export const EVENT_FIRST_TURN = 6;

export const EVENT_CARDS: readonly EventCardId[] = ["storm", "harvest", "fever", "deserter", "merchant", "chapel", "nativeGifts", "silver"];

/** Quantas escolhas cada carta oferece. */
export const EVENT_CHOICES: Readonly<Record<EventCardId, number>> = {
  storm: 2,
  harvest: 2,
  fever: 2,
  deserter: 3,
  merchant: 2,
  chapel: 2,
  nativeGifts: 2,
  silver: 2
};

/** Ouro que cada escolha custa (para o botão saber se dá). */
export const EVENT_COST: Readonly<Partial<Record<`${EventCardId}.${number}`, number>>> = {
  "fever.0": 150,
  "deserter.0": 100,
  "merchant.1": 120,
  "chapel.0": 100,
  "nativeGifts.1": 50
};

export interface EventResult {
  readonly card: EventCardId;
  readonly choice: number;
  /** A sorte ajudou (quando a escolha tem risco). */
  readonly lucky: boolean;
  /** Quantidade envolvida (ouro, carga, bem). */
  readonly amount: number;
  readonly good: Good | null;
}

export type EventError = "no-event" | "bad-choice" | "not-enough-gold" | "gone";
export type EventOutcome = { readonly ok: true; readonly state: GameState; readonly result: EventResult } | { readonly ok: false; readonly error: EventError };

const roll = (state: GameState, salt: number): number => hashToUnit(state.seed, state.turn, salt, 9091);

const coloniesOf = (state: GameState, owner: PlayerId): Colony[] => state.colonies.filter((c) => c.owner === owner);

/** As cartas que fazem sentido agora, já com quem está envolvido. */
const candidates = (state: GameState, player: Player): PendingEvent[] => {
  const mine = coloniesOf(state, player.id);
  const options: PendingEvent[] = [];
  const pick = <T>(list: readonly T[], salt: number): T | undefined => list[Math.floor(roll(state, salt) * list.length)];
  const blank = { colonyId: null, unitId: null, otherId: null };

  const ship = pick(
    state.units.filter(
      (u) => u.owner === player.id && UNIT_INFO[u.kind].domain === "sea" && u.europe === null && isWaterAt(state.map, u.position) && u.repair === 0
    ),
    1
  );
  if (ship !== undefined) options.push({ ...blank, card: "storm", unitId: ship.id });

  const any = pick(mine, 2);
  if (any !== undefined) {
    options.push({ ...blank, card: "harvest", colonyId: any.id });
    options.push({ ...blank, card: "chapel", colonyId: any.id });
  }
  const crowded = pick(mine.filter((c) => workersOf(state, c.id).length >= 3), 3);
  if (crowded !== undefined) options.push({ ...blank, card: "fever", colonyId: crowded.id });
  const port = pick(mine.filter((c) => isCoastal(state, c)), 4);
  if (port !== undefined) options.push({ ...blank, card: "merchant", colonyId: port.id });
  const hills = pick(
    mine.filter((c) => neighbors(state.map, c.position).some((p) => terrainAt(state.map, p) === "hills" || terrainAt(state.map, p) === "mountains")),
    5
  );
  if (hills !== undefined) options.push({ ...blank, card: "silver", colonyId: hills.id });

  const rival = pick(
    state.players.filter((p) => p.id !== player.id && !p.crown && state.colonies.some((c) => c.owner === p.id)),
    6
  );
  if (rival !== undefined && mine.length > 0) options.push({ ...blank, card: "deserter", otherId: rival.id });

  const friend = pick(
    state.settlements.filter(
      (s) =>
        s.attitude >= ATTITUDE_FRIENDLY &&
        isExplored(state, player.id, s.position) &&
        mine.some((c) => chebyshevDistance(c.position, s.position) <= 6)
    ),
    7
  );
  if (friend !== undefined) {
    const near = [...mine].sort((a, b) => chebyshevDistance(a.position, friend.position) - chebyshevDistance(b.position, friend.position))[0];
    if (near !== undefined) options.push({ ...blank, card: "nativeGifts", otherId: friend.id, colonyId: near.id });
  }
  return options;
};

/** Fim de turno: talvez uma carta nova para o jogador. */
export const drawEvent = (state: GameState, playerId: PlayerId): GameState => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.pendingEvent !== null) return state;
  // Ritmo rápido: cartas mais cedo e com mais frequência.
  const fast = isFastPace(state);
  const first = fast ? Math.ceil(EVENT_FIRST_TURN / 2) : EVENT_FIRST_TURN;
  const gap = fast ? Math.ceil(EVENT_GAP / 2) : EVENT_GAP;
  const chance = fast ? EVENT_CHANCE * 1.6 : EVENT_CHANCE;
  if (state.turn < first || state.turn - player.lastEventTurn < gap || roll(state, 0) >= chance) return state;
  const options = candidates(state, player);
  const card = options[Math.floor(roll(state, 8) * options.length)];
  if (card === undefined) return state;
  return { ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, pendingEvent: card, lastEventTurn: state.turn } : p)) };
};

const changeColony = (state: GameState, colonyId: string, update: (c: Colony) => Colony): GameState => ({
  ...state,
  colonies: state.colonies.map((c) => (c.id === colonyId ? update(c) : c))
});

const changeGold = (state: GameState, playerId: PlayerId, delta: number): GameState => ({
  ...state,
  players: state.players.map((p) => (p.id === playerId ? { ...p, gold: p.gold + delta } : p))
});

/** O jogador escolhe uma das opções da carta. */
export const resolveEvent = (state: GameState, playerId: PlayerId, choice: number): EventOutcome => {
  const player = state.players.find((p) => p.id === playerId);
  const pending = player?.pendingEvent ?? null;
  if (player === undefined || pending === null) return { ok: false, error: "no-event" };
  if (!Number.isInteger(choice) || choice < 0 || choice >= EVENT_CHOICES[pending.card]) return { ok: false, error: "bad-choice" };
  const cost = EVENT_COST[`${pending.card}.${choice}`] ?? 0;
  if (player.gold < cost) return { ok: false, error: "not-enough-gold" };

  const cleared: GameState = changeGold(
    { ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, pendingEvent: null } : p)) },
    playerId,
    -cost
  );
  const done = (next: GameState, lucky: boolean, amount: number, good: Good | null = null): EventOutcome => ({
    ok: true,
    state: next,
    result: { card: pending.card, choice, lucky, amount, good }
  });
  const colony = pending.colonyId === null ? undefined : cleared.colonies.find((c) => c.id === pending.colonyId && c.owner === playerId);
  const luck = roll(state, 100 + choice) >= 0.5;

  switch (pending.card) {
    case "storm": {
      const ship = cleared.units.find((u) => u.id === pending.unitId);
      if (ship === undefined) return done(cleared, true, 0);
      // Abrigo: perde o turno. Seguir: metade da carga pode ir ao mar.
      if (choice === 0) return done({ ...cleared, units: cleared.units.map((u) => (u.id === ship.id ? { ...u, movesLeft: 0, destination: null } : u)) }, true, 0);
      if (luck) return done(cleared, true, 0);
      const lost = GOODS.reduce((sum, good) => sum + Math.ceil(amountOf(ship.goods, good) / 2), 0);
      const halved = GOODS.reduce((goods, good) => addAmounts(goods, goodAmount(good, -Math.ceil(amountOf(ship.goods, good) / 2))), ship.goods);
      return done({ ...cleared, units: cleared.units.map((u) => (u.id === ship.id ? { ...u, goods: halved } : u)) }, false, lost);
    }
    case "harvest":
      if (colony === undefined) return { ok: false, error: "gone" };
      if (choice === 0) return done(changeColony(cleared, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount("food", 60)) })), true, 60, "food");
      return done(changeColony(cleared, colony.id, (c) => ({ ...c, liberty: c.liberty + 60 })), true, 60);
    case "fever": {
      if (colony === undefined) return { ok: false, error: "gone" };
      if (choice === 0) return done(cleared, true, cost);
      // Esperar: às vezes a febre leva um colono.
      if (roll(state, 200) >= 0.4) return done(cleared, true, 0);
      const victim = workersOf(cleared, colony.id).at(-1);
      if (victim === undefined) return done(cleared, true, 0);
      return done({ ...cleared, units: cleared.units.filter((u) => u.id !== victim.id) }, false, 1);
    }
    case "deserter": {
      const rival = pending.otherId;
      if (rival === null) return done(cleared, true, 0);
      if (choice === 0) {
        const revealed = coloniesOf(cleared, rival).reduce((acc, c) => revealForPlayer(acc, playerId, c.position, 3), cleared);
        return done(revealed, true, coloniesOf(cleared, rival).length);
      }
      if (choice === 1) return done(cleared, true, 0);
      return done(raiseTension(cleared, playerId, rival, -10), true, 10);
    }
    case "merchant": {
      if (colony === undefined) return { ok: false, error: "gone" };
      if (choice === 1) return done(changeColony(cleared, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount("tools", 50)) })), true, 50, "tools");
      const good = [...GOODS]
        .filter((g) => g !== "food")
        .sort((a, b) => amountOf(colony.storage, b) - amountOf(colony.storage, a))[0];
      const amount = good === undefined ? 0 : Math.min(50, amountOf(colony.storage, good));
      if (good === undefined || amount === 0) return done(cleared, false, 0);
      const gold = Math.round(amount * bidPrice(player.market, good) * 1.2);
      const sold = changeColony(cleared, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount(good, -amount)) }));
      return done(changeGold(sold, playerId, gold), true, gold, good);
    }
    case "chapel":
      if (colony === undefined) return { ok: false, error: "gone" };
      if (choice === 0) return done(changeColony(cleared, colony.id, (c) => ({ ...c, liberty: c.liberty + 40 })), true, 40);
      return done(changeColony(cleared, colony.id, (c) => ({ ...c, liberty: Math.max(0, c.liberty - 30) })), false, 30);
    case "nativeGifts": {
      const village = pending.otherId;
      const warm = (delta: number) => (s: GameState): GameState => ({
        ...s,
        settlements: s.settlements.map((v) => (v.id === village ? { ...v, attitude: Math.min(100, v.attitude + delta) } : v))
      });
      if (choice === 1) return done(warm(15)(cleared), true, 15);
      const fed = colony === undefined ? cleared : changeColony(cleared, colony.id, (c) => ({ ...c, storage: addAmounts(c.storage, goodAmount("food", 40)) }));
      return done(warm(5)(fed), true, 40, "food");
    }
    case "silver": {
      if (choice === 1) return done(cleared, true, 0);
      // A prata enche o cofre, mas o Rei fica sabendo: um ponto a mais de imposto.
      const rich = changeGold(cleared, playerId, 200);
      return done({ ...rich, players: rich.players.map((p) => (p.id === playerId ? { ...p, taxRate: Math.min(70, p.taxRate + 1) } : p)) }, true, 200);
    }
  }
};
