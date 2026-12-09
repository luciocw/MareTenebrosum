/**
 * A metrópole: viagens de ida e volta, compra e venda no mercado,
 * impostos do Rei e recrutamento de gente e navios.
 */
import { drawRecruit, immigrationCost, RECRUIT_INFO, recruitCost, STARTING_POOL, type RecruitProfile } from "./immigration.ts";
import { changeShipGoods, roomFor } from "./cargo.ts";
import { amountOf, goodAmount, type Good } from "./economy.ts";
import { findPlayer } from "./fog.ts";
import { EAST_OCEAN_COLUMNS, startingSeaPosition } from "./generate.ts";
import { isWaterAt } from "./map.ts";
import { applyTrade, askPrice, bidPrice } from "./market.ts";
import { hashToUnit } from "./rng.ts";
import { UNIT_INFO, type UnitKind, hasNationBonus, pacedTurns } from "./rules.ts";
import type { GameEvent, GameState, Player, PlayerId, Unit } from "./types.ts";
import { addUnit, cargoOf, findUnit, freeSlots, maxMoves, replaceUnit } from "./units.ts";

/** Turnos de viagem em cada sentido. */
export const VOYAGE_TURNS = 2;
export const STARTING_GOLD = 1000;
export const VENICE_STARTING_GOLD = 2000;
export const FIRST_RECRUIT_PRICE = 600;
export const RECRUIT_PRICE_STEP = 60;
/** Ouro de vendas entre uma revisão de impostos e a próxima. */
export const TAX_REVIEW_STEP = 1500;
export const MAX_TAX_RATE = 70;
/** Multa para acabar com um boicote: o dobro do valor de 100 unidades. */
export const BOYCOTT_FINE_UNITS = 200;

/** Unidades à venda na Europa (o colono usa o preço de recrutamento, que sobe). */
/** Unidades de preço fixo. Colonos vêm das docas (ver purchaseRecruit). */
export const PURCHASABLE: readonly UnitKind[] = ["soldier", "artillery", "scout", "caravel", "frigate", "privateer"];
export const FIXED_PRICES: Readonly<Partial<Record<UnitKind, number>>> = { soldier: 1500, artillery: 1800, scout: 1200, caravel: 2000, frigate: 4000, privateer: 3000 };

export type EuropeError =
  | "unit-not-found"
  | "not-your-unit"
  | "not-a-ship"
  | "not-on-high-seas"
  | "not-in-europe"
  | "busy"
  | "no-space"
  | "no-goods"
  | "not-enough-gold"
  | "boycotted"
  | "not-boycotted"
  | "no-tax-demand"
  | "independent";

export type EuropeResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: EuropeError };

const fail = (error: EuropeError): EuropeResult => ({ ok: false, error });

export const newPlayer = (id: PlayerId, player: Pick<Player, "nation" | "explored">, ai = false): Player => ({
  id,
  nation: player.nation,
  ai,
  explored: player.explored,
  gold: hasNationBonus(player.nation, "banker") ? VENICE_STARTING_GOLD : STARTING_GOLD,
  taxRate: 0,
  market: {},
  boycotts: [],
  taxDemand: null,
  tradeVolume: 0,
  nextTaxReview: TAX_REVIEW_STEP,
  recruitPrice: FIRST_RECRUIT_PRICE,
  recruitPool: STARTING_POOL,
  crosses: 0,
  immigrantsArrived: 0,
  embassies: [],
  rivalDemand: null,
  pendingEvent: null,
  lastEventTurn: 0,
  inbox: [],
  history: [],
  crownRequest: null,
  lastCrownRequest: 0,
  crown: false,
  fathers: [],
  fatherCandidates: [],
  chosenFather: null,
  fatherProgress: 0,
  independence: "colony",
  declaredTurn: null,
  refRemaining: 0
});

export const updatePlayer = (state: GameState, playerId: PlayerId, update: (player: Player) => Player): GameState => ({
  ...state,
  players: state.players.map((player) => (player.id === playerId ? update(player) : player))
});

/** Mar aberto a leste, de onde se navega para a Europa. */
export const isHighSeas = (state: GameState, unit: Unit): boolean =>
  unit.europe === null && isWaterAt(state.map, unit.position) && unit.position.x >= state.map.width - EAST_OCEAN_COLUMNS;

export const isDockedInEurope = (unit: Unit): boolean => unit.europe?.status === "docked";

const ownShip = (state: GameState, shipId: string): Unit | EuropeError => {
  const ship = findUnit(state, shipId);
  if (ship === null) return "unit-not-found";
  if (ship.owner !== state.currentPlayerId) return "not-your-unit";
  if (UNIT_INFO[ship.kind].domain !== "sea") return "not-a-ship";
  return ship;
};

/** Depois da declaração, a Europa fecha os portos à colônia rebelde. */
const isRebel = (state: GameState): boolean => findPlayer(state, state.currentPlayerId)?.independence === "declared";

/** Parte do alto-mar rumo à Europa, levando carga e passageiros. */
export const sailToEurope = (state: GameState, shipId: string): EuropeResult => {
  const ship = ownShip(state, shipId);
  if (typeof ship === "string") return fail(ship);
  if (isRebel(state)) return fail("independent");
  if (!isHighSeas(state, ship)) return fail("not-on-high-seas");
  if (ship.movesLeft <= 0) return fail("busy");
  return {
    ok: true,
    state: replaceUnit(state, ship.id, (u) => ({
      ...u,
      movesLeft: 0,
      destination: null,
      europe: { status: "outbound", turnsLeft: pacedTurns(state, VOYAGE_TURNS), returnTo: u.position }
    }))
  };
};

/** Zarpa do porto europeu de volta ao Novo Mundo. */
export const sailToNewWorld = (state: GameState, shipId: string): EuropeResult => {
  const ship = ownShip(state, shipId);
  if (typeof ship === "string") return fail(ship);
  if (ship.europe === null || ship.europe.status !== "docked") return fail("not-in-europe");
  const returnTo = ship.europe.returnTo;
  return { ok: true, state: replaceUnit(state, ship.id, (u) => ({ ...u, europe: { status: "inbound", turnsLeft: pacedTurns(state, VOYAGE_TURNS), returnTo } })) };
};

/** Avança as viagens no fim do turno. */
export const advanceVoyages = (state: GameState, playerId: PlayerId): { state: GameState; events: GameEvent[] } => {
  let current = state;
  const events: GameEvent[] = [];
  for (const unit of state.units) {
    if (unit.owner !== playerId || unit.europe === null || unit.europe.status === "docked") continue;
    const voyage = unit.europe;
    const turnsLeft = voyage.turnsLeft - 1;
    if (turnsLeft > 0) {
      current = replaceUnit(current, unit.id, (u) => ({ ...u, europe: { ...voyage, turnsLeft } }));
      continue;
    }
    if (voyage.status === "outbound") {
      current = replaceUnit(current, unit.id, (u) => ({ ...u, europe: { ...voyage, status: "docked", turnsLeft: 0 } }));
      events.push({ kind: "shipReachedEurope", unitId: unit.id });
      continue;
    }
    const arrival = voyage.returnTo;
    current = replaceUnit(current, unit.id, (u) => ({ ...u, europe: null, position: arrival, movesLeft: maxMoves(current, u) }));
    current = cargoOf(current, unit.id).reduce((acc, cargo) => replaceUnit(acc, cargo.id, (c) => ({ ...c, position: arrival })), current);
    events.push({ kind: "shipReachedNewWorld", unitId: unit.id });
  }
  return { state: current, events };
};

const currentPlayer = (state: GameState): Player | null => findPlayer(state, state.currentPlayerId);

/** Vende bens do porão de um navio atracado na Europa; o imposto sai da venda. */
export const sellGoods = (state: GameState, shipId: string, good: Good, amount: number): EuropeResult => {
  if (isRebel(state)) return fail("independent");
  const ship = ownShip(state, shipId);
  if (typeof ship === "string") return fail(ship);
  if (!isDockedInEurope(ship)) return fail("not-in-europe");
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  if (player.boycotts.includes(good)) return fail("boycotted");
  const sold = Math.min(amount, amountOf(ship.goods, good));
  if (sold <= 0) return fail("no-goods");

  const gross = sold * bidPrice(player.market, good);
  const tax = Math.floor((gross * player.taxRate) / 100);
  const unloaded = changeShipGoods(state, ship.id, goodAmount(good, -sold));
  return {
    ok: true,
    state: updatePlayer(unloaded, player.id, (p) => reviewTaxes(state, {
      ...p,
      gold: p.gold + gross - tax,
      market: applyTrade(p.market, p.nation, good, sold),
      tradeVolume: p.tradeVolume + gross,
      // Pedido da Coroa para enviar este bem: a venda conta como entrega.
      crownRequest:
        p.crownRequest?.kind === "ship" && p.crownRequest.accepted && p.crownRequest.good === good
          ? { ...p.crownRequest, progress: p.crownRequest.progress + sold }
          : p.crownRequest
    }, good))
  };
};

/** Compra bens na Europa direto para o porão do navio. */
export const buyGoods = (state: GameState, shipId: string, good: Good, amount: number): EuropeResult => {
  if (isRebel(state)) return fail("independent");
  const ship = ownShip(state, shipId);
  if (typeof ship === "string") return fail(ship);
  if (!isDockedInEurope(ship)) return fail("not-in-europe");
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  if (player.boycotts.includes(good)) return fail("boycotted");
  const price = askPrice(player.market, good);
  const bought = Math.min(amount, roomFor(state, ship, good), Math.floor(player.gold / price));
  if (roomFor(state, ship, good) <= 0) return fail("no-space");
  if (bought <= 0) return fail("not-enough-gold");

  const loaded = changeShipGoods(state, ship.id, goodAmount(good, bought));
  return {
    ok: true,
    state: updatePlayer(loaded, player.id, (p) => ({
      ...p,
      gold: p.gold - bought * price,
      market: applyTrade(p.market, p.nation, good, -bought)
    }))
  };
};

/**
 * Depois de vender o bastante, o Rei pede um aumento de imposto.
 * O pedido fica esperando resposta; o tamanho do aumento é sorteado
 * de forma reproduzível a partir da seed e do turno. Veneza negocia melhor.
 */
const reviewTaxes = (state: GameState, player: Player, good: Good): Player => {
  if (
    player.taxDemand !== null ||
    player.tradeVolume < player.nextTaxReview ||
    player.taxRate >= MAX_TAX_RATE ||
    player.independence === "declared"
  ) {
    return player;
  }
  const roll = hashToUnit(state.seed, state.turn, player.taxRate, player.tradeVolume);
  const raise = Math.max(1, 2 + Math.floor(roll * 5) - (hasNationBonus(player.nation, "banker") ? 1 : 0));
  return {
    ...player,
    taxDemand: { rate: Math.min(MAX_TAX_RATE, player.taxRate + raise), good },
    nextTaxReview: player.nextTaxReview + TAX_REVIEW_STEP
  };
};

/** Aceitar o novo imposto, ou recusar e ver o bem boicotado. */
export const answerTaxDemand = (state: GameState, accept: boolean): EuropeResult => {
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  const demand = player.taxDemand;
  if (demand === null) return fail("no-tax-demand");
  return {
    ok: true,
    state: updatePlayer(state, player.id, (p) => ({
      ...p,
      taxDemand: null,
      taxRate: accept ? demand.rate : p.taxRate,
      boycotts: accept || p.boycotts.includes(demand.good) ? p.boycotts : [...p.boycotts, demand.good]
    }))
  };
};

export const boycottFine = (player: Player, good: Good): number => BOYCOTT_FINE_UNITS * bidPrice(player.market, good);

/** Paga a multa e volta a negociar o bem boicotado. */
export const liftBoycott = (state: GameState, good: Good): EuropeResult => {
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  if (!player.boycotts.includes(good)) return fail("not-boycotted");
  const fine = boycottFine(player, good);
  if (player.gold < fine) return fail("not-enough-gold");
  return {
    ok: true,
    state: updatePlayer(state, player.id, (p) => ({ ...p, gold: p.gold - fine, boycotts: p.boycotts.filter((g) => g !== good) }))
  };
};

export const unitPrice = (player: Player, kind: UnitKind): number =>
  kind === "colonist" ? player.recruitPrice : FIXED_PRICES[kind] ?? player.recruitPrice;

/** Compra uma unidade: aparece no cais europeu (navios já atracados). */
export const purchaseUnit = (state: GameState, kind: UnitKind): EuropeResult => {
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  if (player.independence === "declared") return fail("independent");
  const price = unitPrice(player, kind);
  if (player.gold < price) return fail("not-enough-gold");
  const paid = updatePlayer(state, player.id, (p) => ({
    ...p,
    gold: p.gold - price,
    recruitPrice: kind === "colonist" ? p.recruitPrice + RECRUIT_PRICE_STEP : p.recruitPrice
  }));
  const returnTo = startingSeaPosition(state.map);
  const added = addUnit(paid, {
    kind,
    owner: player.id,
    position: returnTo,
    europe: { status: "docked", turnsLeft: 0, returnTo }
  });
  return { ok: true, state: added.state };
};

/** Põe um imigrante no cais europeu, com o ofício e as ferramentas do seu perfil. */
const landImmigrant = (state: GameState, playerId: PlayerId, profile: RecruitProfile): GameState => {
  const info = RECRUIT_INFO[profile];
  const returnTo = startingSeaPosition(state.map);
  const added = addUnit(state, {
    // A IA não funda missões: o missionário dela chega como colono comum.
    kind: profile === "missionary" && state.players.find((p) => p.id === playerId)?.ai !== true ? "missionary" : "colonist",
    owner: playerId,
    position: returnTo,
    europe: { status: "docked", turnsLeft: 0, returnTo },
    origin: info.origin
  });
  return replaceUnit(added.state, added.unitId, (u) => ({
    ...u,
    skill: info.skill,
    goods: info.tools > 0 ? { tools: info.tools } : u.goods
  }));
};

/** Troca o candidato de uma vaga das docas por um novo, sorteado. */
const refillPool = (state: GameState, player: Player, slot: number): readonly RecruitProfile[] =>
  player.recruitPool.map((profile, i) =>
    i === slot ? drawRecruit(state.seed, state.turn, state.nextUnitId, slot, player.immigrantsArrived) : profile
  );

/** Contrata o candidato de uma vaga das docas. */
export const purchaseRecruit = (state: GameState, slot: number): EuropeResult => {
  const player = currentPlayer(state);
  if (player === null) return fail("not-your-unit");
  if (player.independence === "declared") return fail("independent");
  const profile = player.recruitPool[slot];
  if (profile === undefined) return fail("unit-not-found");
  const price = recruitCost(player.recruitPrice, profile);
  if (player.gold < price) return fail("not-enough-gold");
  const pool = refillPool(state, player, slot);
  const paid = updatePlayer(state, player.id, (p) => ({
    ...p,
    gold: p.gold - price,
    recruitPrice: p.recruitPrice + RECRUIT_PRICE_STEP,
    recruitPool: pool
  }));
  return { ok: true, state: landImmigrant(paid, player.id, profile) };
};

/** Fim de turno: as cruzes se acumulam e, ao bater a meta, o primeiro da fila vem de graça. */
export const progressImmigration = (state: GameState, playerId: PlayerId, crosses: number): { state: GameState; events: GameEvent[] } => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.independence === "declared") return { state, events: [] };
  const total = player.crosses + crosses;
  const cost = immigrationCost(player.immigrantsArrived);
  const first = player.recruitPool[0];
  if (total < cost || first === undefined) {
    return { state: updatePlayer(state, playerId, (p) => ({ ...p, crosses: total })), events: [] };
  }
  const pool = refillPool(state, player, 0);
  const updated = updatePlayer(state, playerId, (p) => ({
    ...p,
    crosses: total - cost,
    immigrantsArrived: p.immigrantsArrived + 1,
    recruitPool: pool
  }));
  return { state: landImmigrant(updated, playerId, first), events: [{ kind: "immigrantArrived", playerId, profile: first }] };
};

/** No cais europeu, uma unidade de terra sobe num navio atracado. */
export const boardInEurope = (state: GameState, unitId: string, shipId: string): EuropeResult => {
  const unit = findUnit(state, unitId);
  const ship = findUnit(state, shipId);
  if (unit === null || ship === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId || ship.owner !== unit.owner) return fail("not-your-unit");
  if (!isDockedInEurope(unit) || !isDockedInEurope(ship)) return fail("not-in-europe");
  if (UNIT_INFO[unit.kind].domain !== "land") return fail("not-a-ship");
  if (freeSlots(state, ship) <= 0) return fail("no-space");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, europe: null, carriedBy: ship.id, movesLeft: 0 })) };
};

/** Passageiro desce do navio para o cais europeu. */
export const leaveShipInEurope = (state: GameState, unitId: string): EuropeResult => {
  const unit = findUnit(state, unitId);
  if (unit === null) return fail("unit-not-found");
  if (unit.owner !== state.currentPlayerId) return fail("not-your-unit");
  const ship = unit.carriedBy === null ? null : findUnit(state, unit.carriedBy);
  if (ship === null || ship.europe === null || !isDockedInEurope(ship)) return fail("not-in-europe");
  return { ok: true, state: replaceUnit(state, unit.id, (u) => ({ ...u, carriedBy: null, europe: ship.europe })) };
};

/** Unidades do jogador na Europa: navios (no cais ou em viagem) e gente no cais. */
export const unitsInEurope = (state: GameState, playerId: PlayerId): Unit[] =>
  state.units.filter((unit) => unit.owner === playerId && unit.europe !== null);
