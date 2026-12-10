/**
 * Povos nativos: aldeias com atitude própria, que ensinam ofícios,
 * comerciam, aceitam presentes, resistem e atacam quando provocadas.
 */
import { chebyshevDistance, inBounds, isWaterAt, neighbors, samePosition, tileIndex } from "./map.ts";
import { addAmounts, amountOf, goodAmount, GOODS, type Good } from "./economy.ts";
import { changeShipGoods, roomFor } from "./cargo.ts";
import { findPlayer, revealForPlayer } from "./fog.ts";
import { updatePlayer } from "./europe.ts";
import { askPrice, bidPrice } from "./market.ts";
import { createRng, hashToUnit } from "./rng.ts";
import { TERRAIN_INFO, UNIT_INFO, hasNationBonus } from "./rules.ts";
import type { CampaignId } from "./campaigns.ts";
import type { Colony, GameEvent, GameMap, GameState, PlayerId, Position, Settlement, TribeId, Unit } from "./types.ts";

export type { TribeId };
import { addUnit, findUnit, replaceUnit } from "./units.ts";

export const TRIBES = [
  // Américas
  "tupi",
  "guarani",
  "aztec",
  "inca",
  "iroquois",
  "sioux",
  // Vinland
  "beothuk",
  "mikmaq",
  "innu",
  // Oceania
  "maori",
  "aboriginal",
  "tahitian"
] as const;

export interface TribeInfo {
  /** Atitude inicial e para onde ela volta com o tempo (0–100). */
  readonly temperament: number;
  /** Ofício que a aldeia ensina: o colono vira especialista neste bem. */
  readonly skill: Good;
  /** O que a aldeia vende. */
  readonly sells: Good;
  /** O que a aldeia mais quer comprar (paga o dobro). */
  readonly wants: readonly Good[];
  /** Cidades (astecas, incas) são maiores, mais ricas e mais fortes. */
  readonly cities: boolean;
}

export const TRIBE_INFO: Readonly<Record<TribeId, TribeInfo>> = {
  tupi: { temperament: 70, skill: "sugar", sells: "sugar", wants: ["tools", "cloth"], cities: false },
  guarani: { temperament: 65, skill: "tobacco", sells: "tobacco", wants: ["cloth", "rum"], cities: false },
  aztec: { temperament: 45, skill: "cotton", sells: "cotton", wants: ["muskets", "cloth", "tools"], cities: true },
  inca: { temperament: 50, skill: "ore", sells: "ore", wants: ["cloth", "tools"], cities: true },
  iroquois: { temperament: 50, skill: "furs", sells: "furs", wants: ["muskets", "tools"], cities: false },
  sioux: { temperament: 40, skill: "food", sells: "furs", wants: ["muskets", "coats"], cities: false },
  beothuk: { temperament: 40, skill: "furs", sells: "furs", wants: ["tools", "cloth"], cities: false },
  mikmaq: { temperament: 65, skill: "food", sells: "furs", wants: ["tools", "muskets"], cities: false },
  innu: { temperament: 55, skill: "lumber", sells: "furs", wants: ["cloth", "tools"], cities: false },
  maori: { temperament: 40, skill: "lumber", sells: "food", wants: ["muskets", "tools"], cities: false },
  aboriginal: { temperament: 60, skill: "food", sells: "food", wants: ["tools", "cloth"], cities: false },
  tahitian: { temperament: 75, skill: "sugar", sells: "sugar", wants: ["cloth", "tools"], cities: false }
};

/** Faixas de atitude. */
export const ATTITUDE_FRIENDLY = 70;
export const ATTITUDE_WARY = 40;
export const ATTITUDE_HOSTILE = 20;
export const GIFT_GOLD = 100;
export const GIFT_ATTITUDE = 10;
export const TRADE_ATTITUDE = 3;
export const SETTLEMENT_STOCK_MAX = 100;
/** Distância até onde a aldeia sente as colônias ocupando suas terras. */
export const LAND_PRESSURE_RANGE = 2;
/** Distância até onde uma aldeia hostil ataca colônias. */
export const RAID_RANGE = 5;

export type AttitudeLevel = "friendly" | "wary" | "tense" | "hostile";

export const attitudeLevel = (attitude: number): AttitudeLevel => {
  if (attitude >= ATTITUDE_FRIENDLY) return "friendly";
  if (attitude >= ATTITUDE_WARY) return "wary";
  if (attitude >= ATTITUDE_HOSTILE) return "tense";
  return "hostile";
};

const clampAttitude = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

/** Povo de cada região do mapa, conforme a campanha. */
const tribeFor = (campaign: CampaignId, map: GameMap, position: Position): TribeId => {
  const latitude = position.y / map.height;
  const westward = position.x / map.width;
  if (campaign === "vinland") {
    if (latitude < 0.35) return "innu";
    return westward > 0.45 ? "beothuk" : "mikmaq";
  }
  if (campaign === "oceania") {
    if (latitude < 0.3) return "tahitian";
    return westward < 0.45 ? "aboriginal" : "maori";
  }
  if (latitude < 0.3) return westward < 0.3 ? "sioux" : "iroquois";
  if (latitude < 0.5) return "aztec";
  if (latitude < 0.7) return westward < 0.3 ? "inca" : "tupi";
  return westward < 0.35 ? "guarani" : "tupi";
};

/** Espalha aldeias pelo continente, longe umas das outras e da chegada europeia. */
export const generateSettlements = (map: GameMap, seed: number, start: Position, campaign: CampaignId = "americas"): Settlement[] => {
  const rng = createRng(seed ^ 0x5eed);
  const land = map.tiles
    .map((terrain, index) => ({ terrain, position: { x: index % map.width, y: Math.floor(index / map.width) } }))
    .filter(({ terrain }) => !TERRAIN_INFO[terrain].isWater && terrain !== "mountains");
  const target = Math.min(16, Math.max(4, Math.floor(land.length / 55)));

  const placed: Settlement[] = [];
  for (let attempt = 0; attempt < land.length * 2 && placed.length < target; attempt++) {
    const candidate = land[rng.int(0, land.length - 1)];
    if (candidate === undefined) continue;
    const { position } = candidate;
    if (chebyshevDistance(position, start) < 6) continue;
    if (placed.some((s) => chebyshevDistance(s.position, position) < 4)) continue;
    const tribe = tribeFor(campaign, map, position);
    placed.push({
      id: `n${placed.length + 1}`,
      tribe,
      position,
      attitude: TRIBE_INFO[tribe].temperament,
      taught: false,
      visited: false,
      mission: null,
      landGranted: [],
      lastTribute: -100,
      ally: null,
      allyDue: 0,
      saturation: 0,
      stock: SETTLEMENT_STOCK_MAX
    });
  }
  return placed;
};

// ── Povos com agenda própria ────────────────────────────────────

/** Postura de um povo inteiro diante das colônias, somando todas as suas aldeias. */
export type PeopleStance = "confederation" | "watchful" | "pact";

/** Atitude média abaixo da qual as aldeias de um povo se unem contra as colônias. */
export const CONFEDERATION_ATTITUDE = 30;
/** Aldeias necessárias para formar uma confederação. */
export const CONFEDERATION_VILLAGES = 2;
/** Atitude média a partir da qual o povo firma um pacto de boa vizinhança. */
export const PACT_ATTITUDE = ATTITUDE_FRIENDLY;
/** Chance de ataque por turno de cada aldeia: normal e em confederação. */
export const RAID_CHANCE = 0.35;
export const CONFEDERATION_RAID_CHANCE = 0.5;
/** Povo em pacto paga melhor pelo que compra. */
export const PACT_BID_BONUS = 1.25;
/** De quantos em quantos turnos um povo funda uma aldeia nova em terra livre. */
export const VILLAGE_GROWTH_TURNS = 40;
/** Limite de aldeias por povo. */
export const MAX_VILLAGES_PER_PEOPLE = 4;
/** A aldeia nova nasce a esta distância de uma aldeia do mesmo povo. */
const NEW_VILLAGE_NEAR = 3;
const NEW_VILLAGE_FAR = 6;
/** Distância mínima de uma aldeia nova a qualquer colônia. */
const NEW_VILLAGE_FROM_COLONY = 3;

export interface PeopleStanding {
  readonly tribe: TribeId;
  readonly villages: number;
  /** Atitude média das aldeias do povo (0–100). */
  readonly average: number;
  readonly stance: PeopleStance;
}

/** Como está um povo: quantas aldeias tem e que postura tomou. */
export const peopleStanding = (state: GameState, tribe: TribeId): PeopleStanding => {
  const villages = state.settlements.filter((s) => s.tribe === tribe);
  const average = villages.length === 0 ? 0 : Math.round(villages.reduce((sum, s) => sum + s.attitude, 0) / villages.length);
  const stance: PeopleStance =
    villages.length >= CONFEDERATION_VILLAGES && average < CONFEDERATION_ATTITUDE
      ? "confederation"
      : villages.length > 0 && average >= PACT_ATTITUDE
        ? "pact"
        : "watchful";
  return { tribe, villages: villages.length, average, stance };
};

export interface PeopleFate extends PeopleStanding {
  /** Aldeias deste povo destruídas durante a partida. */
  readonly razed: number;
}

/** Destino de cada povo ao fim da partida: os que ainda têm aldeias e os que as perderam todas. */
export const peoplesFate = (state: GameState): PeopleFate[] =>
  TRIBES.filter((tribe) => state.settlements.some((s) => s.tribe === tribe) || state.razed.some((r) => r.tribe === tribe)).map((tribe) => ({
    ...peopleStanding(state, tribe),
    razed: state.razed.filter((r) => r.tribe === tribe).length
  }));

/** Todos os povos que ainda têm aldeias no mapa. */
export const peoplesOf = (state: GameState): PeopleStanding[] =>
  TRIBES.filter((tribe) => state.settlements.some((s) => s.tribe === tribe)).map((tribe) => peopleStanding(state, tribe));

/** Lugar para uma aldeia nova: terra livre perto do próprio povo e longe de colônias e de outras aldeias. */
const newVillageSite = (state: GameState, tribe: TribeId): Position | null => {
  const own = state.settlements.filter((s) => s.tribe === tribe);
  let best: Position | null = null;
  let bestRoll = -1;
  for (let index = 0; index < state.map.tiles.length; index++) {
    const terrain = state.map.tiles[index];
    if (terrain === undefined || TERRAIN_INFO[terrain].isWater || terrain === "mountains") continue;
    const position = { x: index % state.map.width, y: Math.floor(index / state.map.width) };
    const nearest = Math.min(...own.map((s) => chebyshevDistance(s.position, position)));
    if (nearest < NEW_VILLAGE_NEAR || nearest > NEW_VILLAGE_FAR) continue;
    if (state.settlements.some((s) => chebyshevDistance(s.position, position) < NEW_VILLAGE_NEAR)) continue;
    if (state.colonies.some((c) => chebyshevDistance(c.position, position) < NEW_VILLAGE_FROM_COLONY)) continue;
    if (state.units.some((u) => u.carriedBy === null && u.europe === null && samePosition(u.position, position))) continue;
    const roll = hashToUnit(state.seed, state.turn, index, tribe.length);
    if (roll > bestRoll) {
      best = position;
      bestRoll = roll;
    }
  }
  return best;
};

/**
 * Os povos também crescem: de tempos em tempos, quem está em paz funda uma aldeia
 * nova em terra livre. Quem demora a ocupar o mapa encontra a terra já tomada.
 */
const growPeoples = (state: GameState, events: GameEvent[]): GameState => {
  let current = state;
  TRIBES.forEach((tribe, order) => {
    // Cada povo cresce num turno diferente, para não surgirem todas as aldeias de uma vez.
    if ((current.turn + order * 7) % VILLAGE_GROWTH_TURNS !== 0) return;
    const standing = peopleStanding(current, tribe);
    // Só cresce quem está em paz: atitude média pelo menos cautelosa.
    if (standing.villages === 0 || standing.villages >= MAX_VILLAGES_PER_PEOPLE || standing.average < ATTITUDE_WARY) return;
    const position = newVillageSite(current, tribe);
    if (position === null) return;
    const id = `n${current.turn}-${order}`;
    const village: Settlement = {
      id,
      tribe,
      position,
      attitude: standing.average,
      taught: false,
      visited: false,
      mission: null,
      landGranted: [],
      lastTribute: -100,
      ally: null,
      allyDue: 0,
      saturation: 0,
      stock: SETTLEMENT_STOCK_MAX
    };
    current = { ...current, settlements: [...current.settlements, village] };
    events.push({ kind: "villageFounded", tribe, settlementId: id });
  });
  return current;
};

export const settlementAt = (state: GameState, position: Position): Settlement | null =>
  state.settlements.find((s) => samePosition(s.position, position)) ?? null;

export const findSettlement = (state: GameState, settlementId: string): Settlement | null =>
  state.settlements.find((s) => s.id === settlementId) ?? null;

const replaceSettlement = (state: GameState, settlementId: string, update: (s: Settlement) => Settlement): GameState => ({
  ...state,
  settlements: state.settlements.map((s) => (s.id === settlementId ? update(s) : s))
});

/** Muda a atitude de todas as aldeias de um povo. */
const shiftTribe = (state: GameState, tribe: TribeId, delta: number): GameState => ({
  ...state,
  settlements: state.settlements.map((s) => (s.tribe === tribe ? { ...s, attitude: clampAttitude(s.attitude + delta) } : s))
});

export type NativeError =
  | "unit-not-found"
  | "not-your-unit"
  | "settlement-not-found"
  | "not-adjacent"
  | "no-moves-left"
  | "already-visited"
  | "already-taught"
  | "already-skilled"
  | "refused"
  | "wrong-unit"
  | "not-a-missionary"
  | "no-goods"
  | "no-space"
  | "no-stock"
  | "not-enough-gold"
  | "has-mission"
  | "already-granted"
  | "not-friendly-enough"
  | "too-soon"
  | "has-ally"
  | "not-allied"
  | "not-due";

/** O que aconteceu numa interação, para o diário de bordo. */
export type NativeOutcome =
  | { readonly kind: "gift"; readonly gold: number }
  | { readonly kind: "tales" }
  | { readonly kind: "welcome" }
  | { readonly kind: "learned"; readonly skill: Good }
  | { readonly kind: "victory"; readonly gold: number }
  | { readonly kind: "defeat" }
  | { readonly kind: "sold"; readonly gold: number; readonly good: Good; readonly amount: number }
  | { readonly kind: "bought"; readonly good: Good; readonly amount: number; readonly gold: number }
  | { readonly kind: "giftGiven" }
  | { readonly kind: "missionFounded" }
  | { readonly kind: "landBought"; readonly gold: number }
  | { readonly kind: "goodsGiven"; readonly good: Good; readonly amount: number; readonly wanted: boolean }
  | { readonly kind: "guideHired"; readonly gold: number }
  | { readonly kind: "tribute"; readonly gold: number }
  | { readonly kind: "tributeRefused" }
  | { readonly kind: "allianceFormed"; readonly gold: number }
  | { readonly kind: "allyGifted"; readonly gold: number };

export type NativeResult =
  | { readonly ok: true; readonly state: GameState; readonly outcome: NativeOutcome }
  | { readonly ok: false; readonly error: NativeError };

const fail = (error: NativeError): NativeResult => ({ ok: false, error });

interface Encounter {
  readonly unit: Unit;
  readonly settlement: Settlement;
}

/** Valida que a unidade do jogador está ao lado da aldeia e pode agir. */
const encounter = (state: GameState, unitId: string, settlementId: string, needsMoves = true): Encounter | NativeError => {
  const unit = findUnit(state, unitId);
  if (unit === null) return "unit-not-found";
  if (unit.owner !== state.currentPlayerId) return "not-your-unit";
  const settlement = findSettlement(state, settlementId);
  if (settlement === null) return "settlement-not-found";
  if (unit.europe !== null || unit.work !== null || chebyshevDistance(unit.position, settlement.position) !== 1) return "not-adjacent";
  if (needsMoves && unit.movesLeft <= 0) return "no-moves-left";
  return { unit, settlement };
};

const roll = (state: GameState, settlement: Settlement, salt: number): number =>
  hashToUnit(state.seed, state.turn, tileIndex(state.map, settlement.position), salt);

const spendTurn = (state: GameState, unitId: string): GameState =>
  replaceUnit(state, unitId, (u) => ({ ...u, movesLeft: 0, destination: null }));

/** Batedor fala com o chefe: presente em ouro, histórias que revelam o mapa, ou só boas-vindas. */
export const speakToChief = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (unit.kind !== "scout") return fail("wrong-unit");
  if (settlement.visited) return fail("already-visited");

  let current = spendTurn(replaceSettlement(state, settlement.id, (s) => ({ ...s, visited: true, attitude: clampAttitude(s.attitude + 5) })), unit.id);
  const chance = roll(state, settlement, 1);
  if (chance < 0.4) {
    const gold = 50 + Math.floor(roll(state, settlement, 2) * 101);
    current = updatePlayer(current, unit.owner, (p) => ({ ...p, gold: p.gold + gold }));
    return { ok: true, state: current, outcome: { kind: "gift", gold } };
  }
  if (chance < 0.8) {
    current = revealForPlayer(current, unit.owner, settlement.position, 6);
    return { ok: true, state: current, outcome: { kind: "tales" } };
  }
  return { ok: true, state: current, outcome: { kind: "welcome" } };
};

/** Colono aprende o ofício da aldeia e vira especialista. Cada aldeia ensina uma vez. */
export const learnSkill = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (unit.kind !== "colonist") return fail("wrong-unit");
  if (unit.skill !== null) return fail("already-skilled");
  if (settlement.taught) return fail("already-taught");
  if (settlement.attitude < ATTITUDE_WARY) return fail("refused");
  const skill = TRIBE_INFO[settlement.tribe].skill;
  const taught = replaceSettlement(state, settlement.id, (s) => ({ ...s, taught: true }));
  return { ok: true, state: spendTurn(replaceUnit(taught, unit.id, (u) => ({ ...u, skill })), unit.id), outcome: { kind: "learned", skill } };
};

/** Ouro, em vez de bens, como presente: melhora a atitude. */
export const giveGift = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const player = findPlayer(state, met.unit.owner);
  if (player === null || player.gold < GIFT_GOLD) return fail("not-enough-gold");
  const paid = updatePlayer(state, player.id, (p) => ({ ...p, gold: p.gold - GIFT_GOLD }));
  return {
    ok: true,
    // Diplomatas (França, irlandeses): o presente vale o dobro.
    state: replaceSettlement(paid, met.settlement.id, (s) => ({
      ...s,
      attitude: clampAttitude(s.attitude + GIFT_ATTITUDE * (hasNationBonus(player.nation, "diplomat") ? 2 : 1))
    })),
    outcome: { kind: "giftGiven" }
  };
};

/** Força de ataque e de defesa para o combate. */
export const SOLDIER_ATTACK = 2;
export const VILLAGE_DEFENSE = 1;
export const CITY_DEFENSE = 2;

/**
 * Soldado ataca a aldeia. Vitória: a aldeia é destruída, o ouro saqueado,
 * e o povo inteiro passa a odiar a colônia. Derrota: o soldado perde as armas.
 */
export const attackSettlement = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (unit.kind !== "soldier") return fail("wrong-unit");

  const info = TRIBE_INFO[settlement.tribe];
  const defense = info.cities ? CITY_DEFENSE : VILLAGE_DEFENSE;
  // Conquistadores (Espanha, normandos) atacam aldeias com mais força.
  const attack = SOLDIER_ATTACK * (hasNationBonus(findPlayer(state, unit.owner)?.nation, "conquest") ? 1.5 : 1);
  const winChance = attack / (attack + defense);
  const won = roll(state, settlement, 3) < winChance;

  if (!won) {
    const lost = shiftTribe(spendTurn(replaceUnit(state, unit.id, (u) => ({ ...u, kind: "colonist" })), unit.id), settlement.tribe, -20);
    return { ok: true, state: lost, outcome: { kind: "defeat" } };
  }

  const gold = info.cities ? 200 + Math.floor(roll(state, settlement, 4) * 301) : 50 + Math.floor(roll(state, settlement, 4) * 101);
  const razed: GameState = {
    ...state,
    settlements: state.settlements.filter((s) => s.id !== settlement.id),
    razed: [...state.razed, { tribe: settlement.tribe, by: unit.owner, year: state.year }]
  };
  const angered = shiftTribe(spendTurn(razed, unit.id), settlement.tribe, -40);
  return {
    ok: true,
    state: updatePlayer(angered, unit.owner, (p) => ({ ...p, gold: p.gold + gold })),
    outcome: { kind: "victory", gold }
  };
};

/** Preço por unidade que a aldeia paga, caindo conforme ela fica saturada. */
export const nativeBid = (state: GameState, settlement: Settlement, good: Good): number => {
  const player = findPlayer(state, state.currentPlayerId);
  const base = player === null ? 1 : bidPrice(player.market, good);
  const wanted = TRIBE_INFO[settlement.tribe].wants.includes(good) ? 2 : 1;
  // Cada aldeia tem o seu gosto: até 15% a mais ou a menos que a vizinha.
  const taste = 0.85 + hashToUnit(state.seed, tileIndex(state.map, settlement.position), good.charCodeAt(0), 31) * 0.3;
  const pact = peopleStanding(state, settlement.tribe).stance === "pact" ? PACT_BID_BONUS : 1;
  return Math.max(1, Math.floor((base * wanted * taste * pact * 100) / (100 + settlement.saturation)));
};

/** Navio ao lado de uma aldeia costeira vende a carga. */
export const sellToSettlement = (state: GameState, shipId: string, settlementId: string, good: Good): NativeResult => {
  const met = encounter(state, shipId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (UNIT_INFO[unit.kind].cargoSlots === 0) return fail("wrong-unit");
  const amount = amountOf(unit.goods, good);
  if (amount <= 0) return fail("no-goods");
  if (settlement.attitude < ATTITUDE_HOSTILE) return fail("refused");

  const gold = amount * nativeBid(state, settlement, good);
  const unloaded = changeShipGoods(state, unit.id, goodAmount(good, -amount));
  const pleased = replaceSettlement(unloaded, settlement.id, (s) => ({
    ...s,
    saturation: s.saturation + Math.ceil(amount / 2),
    attitude: clampAttitude(s.attitude + TRADE_ATTITUDE)
  }));
  return {
    ok: true,
    state: updatePlayer(pleased, unit.owner, (p) => ({ ...p, gold: p.gold + gold })),
    outcome: { kind: "sold", gold, good, amount }
  };
};

/** Preço de 1 unidade do que a aldeia vende: metade do preço europeu. */
export const nativeAsk = (state: GameState, settlement: Settlement): number => {
  const player = findPlayer(state, state.currentPlayerId);
  const good = TRIBE_INFO[settlement.tribe].sells;
  return Math.max(1, Math.floor((player === null ? 2 : askPrice(player.market, good)) / 2));
};

/** Navio compra o que a aldeia produz, até o estoque dela. */
export const buyFromSettlement = (state: GameState, shipId: string, settlementId: string): NativeResult => {
  const met = encounter(state, shipId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (UNIT_INFO[unit.kind].cargoSlots === 0) return fail("wrong-unit");
  if (settlement.attitude < ATTITUDE_HOSTILE) return fail("refused");
  const good = TRIBE_INFO[settlement.tribe].sells;
  const player = findPlayer(state, unit.owner);
  if (player === null) return fail("not-your-unit");
  const price = nativeAsk(state, settlement);
  const amount = Math.min(settlement.stock, roomFor(state, unit, good), Math.floor(player.gold / price));
  if (settlement.stock <= 0) return fail("no-stock");
  if (roomFor(state, unit, good) <= 0) return fail("no-space");
  if (amount <= 0) return fail("not-enough-gold");

  const loaded = changeShipGoods(state, unit.id, goodAmount(good, amount));
  const sold = replaceSettlement(loaded, settlement.id, (s) => ({ ...s, stock: s.stock - amount, attitude: clampAttitude(s.attitude + 1) }));
  return {
    ok: true,
    state: updatePlayer(sold, player.id, (p) => ({ ...p, gold: p.gold - amount * price })),
    outcome: { kind: "bought", good, amount, gold: amount * price }
  };
};

/** Colônias perto demais de uma aldeia irritam, a não ser que as terras tenham sido compradas. */
export const coloniesPressing = (state: GameState, settlement: Settlement, owner: PlayerId): Colony[] =>
  settlement.landGranted.includes(owner)
    ? []
    : state.colonies.filter((c) => c.owner === owner && chebyshevDistance(c.position, settlement.position) <= LAND_PRESSURE_RANGE);

// ── Relações com as aldeias ─────────────────────────────────────

/** Atitude ganha ao fundar uma missão. */
export const MISSION_ATTITUDE = 15;
/** Chance por turno de uma missão trazer um convertido. */
export const CONVERT_CHANCE = 0.08;
/** Ouro para comprar as terras ao redor da aldeia. */
export const LAND_PRICE = 300;
/** Ouro para contratar um guia (vira um batedor). */
export const GUIDE_PRICE = 400;
/** Turnos entre dois tributos da mesma aldeia. */
export const TRIBUTE_COOLDOWN = 12;
/** Bens dados de uma vez como presente. */
export const GOODS_GIFT_AMOUNT = 100;

/** Um colono funda uma missão na aldeia: ele fica por lá e a aldeia passa a gerar convertidos. */
export const foundMission = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  // Só missionários fundam missões.
  if (unit.kind !== "missionary") return fail("not-a-missionary");
  if (settlement.mission !== null) return fail("has-mission");
  if (settlement.attitude < ATTITUDE_WARY) return fail("refused");
  const withoutMissionary = { ...state, units: state.units.filter((u) => u.id !== unit.id) };
  return {
    ok: true,
    state: replaceSettlement(withoutMissionary, settlement.id, (s) => ({
      ...s,
      mission: unit.owner,
      attitude: clampAttitude(s.attitude + MISSION_ATTITUDE)
    })),
    outcome: { kind: "missionFounded" }
  };
};

/** Compra as terras ao redor: colônias próximas deixam de irritar a aldeia. */
export const buyLand = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (settlement.landGranted.includes(unit.owner)) return fail("already-granted");
  if (settlement.attitude < ATTITUDE_HOSTILE) return fail("refused");
  const player = findPlayer(state, unit.owner);
  if (player === null || player.gold < LAND_PRICE) return fail("not-enough-gold");
  const paid = updatePlayer(state, player.id, (p) => ({ ...p, gold: p.gold - LAND_PRICE }));
  return {
    ok: true,
    state: replaceSettlement(paid, settlement.id, (s) => ({
      ...s,
      landGranted: [...s.landGranted, unit.owner],
      attitude: clampAttitude(s.attitude + 5)
    })),
    outcome: { kind: "landBought", gold: LAND_PRICE }
  };
};

/** Presente em bens: o que a aldeia quer vale muito mais que ouro. */
export const giveGoods = (state: GameState, unitId: string, settlementId: string, good: Good): NativeResult => {
  const met = encounter(state, unitId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (UNIT_INFO[unit.kind].cargoSlots === 0) return fail("wrong-unit");
  const amount = Math.min(GOODS_GIFT_AMOUNT, amountOf(unit.goods, good));
  if (amount <= 0) return fail("no-goods");
  const wanted = TRIBE_INFO[settlement.tribe].wants.includes(good);
  const diplomat = hasNationBonus(findPlayer(state, unit.owner)?.nation, "diplomat") ? 2 : 1;
  const boost = Math.round((wanted ? 20 : 8) * (amount / GOODS_GIFT_AMOUNT) * diplomat);
  const given = replaceUnit(state, unit.id, (u) => ({ ...u, goods: addAmounts(u.goods, goodAmount(good, -amount)) }));
  return {
    ok: true,
    state: replaceSettlement(given, settlement.id, (s) => ({ ...s, attitude: clampAttitude(s.attitude + boost) })),
    outcome: { kind: "goodsGiven", good, amount, wanted }
  };
};

/** Aldeia amiga cede um guia: aparece um batedor ao lado da unidade. */
export const hireGuide = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId, false);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (settlement.attitude < ATTITUDE_FRIENDLY) return fail("not-friendly-enough");
  const player = findPlayer(state, unit.owner);
  if (player === null || player.gold < GUIDE_PRICE) return fail("not-enough-gold");
  const land = isWaterAt(state.map, unit.position)
    ? approachTiles(state.map, settlement).find((p) => !isWaterAt(state.map, p))
    : unit.position;
  if (land === undefined) return fail("not-adjacent");
  const paid = updatePlayer(state, player.id, (p) => ({ ...p, gold: p.gold - GUIDE_PRICE }));
  const guide = addUnit(paid, { kind: "scout", owner: unit.owner, position: land });
  return {
    ok: true,
    state: replaceSettlement(guide.state, settlement.id, (s) => ({ ...s, attitude: clampAttitude(s.attitude - 5) })),
    outcome: { kind: "guideHired", gold: GUIDE_PRICE }
  };
};

/** Soldado exige tributo: ouro na hora, mas a aldeia guarda rancor. Aldeia grande pode recusar. */
export const demandTribute = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (unit.kind !== "soldier") return fail("wrong-unit");
  if (state.turn - settlement.lastTribute < TRIBUTE_COOLDOWN) return fail("too-soon");
  const info = TRIBE_INFO[settlement.tribe];
  const refuseChance = info.cities ? 0.45 : 0.25;
  const marked = replaceSettlement(spendTurn(state, unit.id), settlement.id, (s) => ({
    ...s,
    lastTribute: state.turn,
    attitude: clampAttitude(s.attitude - 25)
  }));
  if (roll(state, settlement, 11) < refuseChance) return { ok: true, state: marked, outcome: { kind: "tributeRefused" } };
  const gold = (info.cities ? 150 : 60) + Math.floor(roll(state, settlement, 12) * 100);
  return {
    ok: true,
    state: updatePlayer(marked, unit.owner, (p) => ({ ...p, gold: p.gold + gold })),
    outcome: { kind: "tribute", gold }
  };
};

/** Presente que sela a aliança. */
export const ALLIANCE_GOLD = 300;
/** Presente periódico que a aliada espera. */
export const ALLY_UPKEEP = 100;
/** De quantos em quantos turnos a aliada pede presente. */
export const ALLY_GIFT_TURNS = 10;
/** Turnos de tolerância depois do pedido antes de a aliança acabar. */
export const ALLY_GRACE = 5;
/** Distância em que os guerreiros aliados ajudam a defender as colônias. */
export const ALLY_RANGE = 5;
/** Chance por turno de a aliada atacar uma colônia de quem está em guerra com o aliado. */
export const ALLY_RAID_CHANCE = 0.25;

/** Aliança com uma aldeia amiga: um presente sela o acordo. */
export const formAlliance = (state: GameState, unitId: string, settlementId: string): NativeResult => {
  const met = encounter(state, unitId, settlementId);
  if (typeof met === "string") return fail(met);
  const { unit, settlement } = met;
  if (settlement.ally !== null) return fail("has-ally");
  if (settlement.attitude < ATTITUDE_FRIENDLY) return fail("not-friendly-enough");
  const player = state.players.find((p) => p.id === unit.owner);
  if (player === undefined || player.gold < ALLIANCE_GOLD) return fail("not-enough-gold");
  const paid = updatePlayer(spendTurn(state, unit.id), unit.owner, (p) => ({ ...p, gold: p.gold - ALLIANCE_GOLD }));
  return {
    ok: true,
    state: replaceSettlement(paid, settlement.id, (s) => ({ ...s, ally: unit.owner, allyDue: state.turn + ALLY_GIFT_TURNS })),
    outcome: { kind: "allianceFormed", gold: ALLIANCE_GOLD }
  };
};

/** Mandar o presente que a aliada pediu (vai por mensageiro, sem precisar de unidade ao lado). */
export const giftAlly = (state: GameState, playerId: PlayerId, settlementId: string): NativeResult => {
  const settlement = findSettlement(state, settlementId);
  if (settlement === null) return fail("settlement-not-found");
  if (settlement.ally !== playerId) return fail("not-allied");
  if (state.turn < settlement.allyDue) return fail("not-due");
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.gold < ALLY_UPKEEP) return fail("not-enough-gold");
  const paid = updatePlayer(state, playerId, (p) => ({ ...p, gold: p.gold - ALLY_UPKEEP }));
  return {
    ok: true,
    state: replaceSettlement(paid, settlementId, (s) => ({ ...s, allyDue: state.turn + ALLY_GIFT_TURNS, attitude: clampAttitude(s.attitude + 5) })),
    outcome: { kind: "allyGifted", gold: ALLY_UPKEEP }
  };
};

/** A colônia tem aldeia aliada por perto, cujos guerreiros ajudam na defesa? */
export const hasAllyNear = (state: GameState, colony: Colony): boolean =>
  state.settlements.some((s) => s.ally === colony.owner && chebyshevDistance(s.position, colony.position) <= ALLY_RANGE);

/** A aliança no turno: presentes pedidos, paciência que acaba e ataques aos inimigos do aliado. */
const runAlliance = (state: GameState, settlement: Settlement, events: GameEvent[]): GameState => {
  const ally = settlement.ally;
  if (ally === null) return state;
  const end = (penalty: number): GameState => {
    events.push({ kind: "allianceEnded", settlementId: settlement.id });
    return replaceSettlement(state, settlement.id, (s) => ({ ...s, ally: null, attitude: clampAttitude(s.attitude - penalty) }));
  };
  if (settlement.attitude < ATTITUDE_WARY) return end(0);
  if (state.turn > settlement.allyDue + ALLY_GRACE) return end(20);
  if (state.turn === settlement.allyDue) events.push({ kind: "allyGiftDue", settlementId: settlement.id });

  const enemy = state.colonies
    .filter(
      (c) =>
        c.owner !== ally &&
        state.diplomacy.some((r) => r.stance === "war" && ((r.a === ally && r.b === c.owner) || (r.b === ally && r.a === c.owner))) &&
        chebyshevDistance(c.position, settlement.position) <= RAID_RANGE
    )
    .sort((a, b) => chebyshevDistance(a.position, settlement.position) - chebyshevDistance(b.position, settlement.position))[0];
  if (enemy === undefined || roll(state, settlement, 21) >= ALLY_RAID_CHANCE) return state;
  const raid = raidColony(state, settlement, enemy);
  const looted = raid.event.kind === "colonyRaided" ? raid.event : null;
  events.push({ kind: "allyRaid", settlementId: settlement.id, colonyId: enemy.id, good: looted?.good ?? null, amount: looted?.amount ?? 0 });
  return raid.state;
};

/** Missões: um pouco mais de amizade a cada turno e, às vezes, um convertido vem à colônia. */
const runMissions = (state: GameState, playerIds: readonly PlayerId[]): { state: GameState; events: GameEvent[] } => {
  let current = state;
  const events: GameEvent[] = [];
  for (const settlement of state.settlements) {
    const owner = settlement.mission;
    if (owner === null || !playerIds.includes(owner)) continue;
    current = replaceSettlement(current, settlement.id, (s) => ({ ...s, attitude: clampAttitude(s.attitude + 1) }));
    if (settlement.attitude < ATTITUDE_WARY || roll(current, settlement, 13) >= CONVERT_CHANCE) continue;
    const land = approachTiles(current.map, settlement).find((p) => !isWaterAt(current.map, p) && !current.units.some((u) => u.owner !== owner && u.europe === null && samePosition(u.position, p)));
    if (land === undefined) continue;
    const convert = addUnit(current, { kind: "colonist", owner, position: land, origin: "convert" });
    current = convert.state;
    events.push({ kind: "convertJoined", playerId: owner, settlementId: settlement.id, unitId: convert.unitId });
  }
  return { state: current, events };
};

/**
 * Turno dos nativos: a atitude volta devagar ao temperamento do povo,
 * colônias próximas irritam, o estoque se refaz, e aldeias hostis atacam.
 */
export const runNatives = (state: GameState, playerIds: readonly PlayerId[]): { state: GameState; events: GameEvent[] } => {
  const missions = runMissions(state, playerIds);
  let current = missions.state;
  const events: GameEvent[] = [...missions.events];
  // Postura de cada povo no começo do turno: vale para o turno inteiro.
  const stances = new Map(peoplesOf(state).map((p) => [p.tribe, p.stance]));

  for (const settlement of state.settlements) {
    const temperament = TRIBE_INFO[settlement.tribe].temperament;
    const drift = Math.sign(temperament - settlement.attitude);
    const pressure = playerIds.reduce((sum, id) => sum + coloniesPressing(state, settlement, id).length, 0);
    // Povo em pacto tolera melhor os vizinhos: a pressão das colônias pesa a metade.
    const pressureWeight = stances.get(settlement.tribe) === "pact" ? 1 : 2;
    current = replaceSettlement(current, settlement.id, (s) => ({
      ...s,
      attitude: clampAttitude(s.attitude + drift - pressure * pressureWeight),
      saturation: Math.max(0, s.saturation - 10),
      stock: Math.min(SETTLEMENT_STOCK_MAX, s.stock + 10)
    }));

    const allied = findSettlement(current, settlement.id);
    if (allied !== null) current = runAlliance(current, allied, events);
    const updated = findSettlement(current, settlement.id);
    // Em confederação, todas as aldeias do povo atacam, mesmo as que sozinhas não seriam hostis.
    const confederated = stances.get(settlement.tribe) === "confederation";
    if (updated === null || (updated.attitude >= ATTITUDE_HOSTILE && !confederated)) continue;
    const target = current.colonies
      .filter((c) => playerIds.includes(c.owner) && c.owner !== updated.ally && chebyshevDistance(c.position, updated.position) <= RAID_RANGE)
      .sort((a, b) => chebyshevDistance(a.position, updated.position) - chebyshevDistance(b.position, updated.position))[0];
    if (target === undefined || roll(current, updated, 7) > (confederated ? CONFEDERATION_RAID_CHANCE : RAID_CHANCE)) continue;
    const raid = raidColony(current, updated, target);
    current = raid.state;
    events.push(raid.event);
  }
  current = growPeoples(current, events);
  // Avisa quando um povo muda de postura.
  for (const after of peoplesOf(current)) {
    const before = stances.get(after.tribe);
    if (before !== undefined && before !== after.stance) events.push({ kind: "peopleStance", tribe: after.tribe, stance: after.stance });
  }
  return { state: current, events };
};

/** Um ataque nativo: paliçada ou soldados na colônia repelem; senão, bens são levados. */
const raidColony = (state: GameState, settlement: Settlement, colony: Colony): { state: GameState; event: GameEvent } => {
  const defended =
    (colony.buildings.stockade ?? 0) > 0 ||
    state.units.some((u) => u.kind === "soldier" && u.carriedBy === null && u.europe === null && samePosition(u.position, colony.position));
  if (defended) {
    return { state, event: { kind: "raidRepelled", colonyId: colony.id, settlementId: settlement.id } };
  }
  const stocked = GOODS.filter((good) => amountOf(colony.storage, good) > 0);
  const good = stocked[Math.floor(roll(state, settlement, 8) * stocked.length)];
  if (good === undefined) {
    return { state, event: { kind: "colonyRaided", colonyId: colony.id, settlementId: settlement.id, good: null, amount: 0 } };
  }
  const amount = Math.ceil(amountOf(colony.storage, good) / 2);
  return {
    state: {
      ...state,
      colonies: state.colonies.map((c) => (c.id === colony.id ? { ...c, storage: addAmounts(c.storage, goodAmount(good, -amount)) } : c))
    },
    event: { kind: "colonyRaided", colonyId: colony.id, settlementId: settlement.id, good, amount }
  };
};

/** Pontos de onde dá para interagir com a aldeia (vizinhos). */
export const approachTiles = (map: GameMap, settlement: Settlement): Position[] =>
  neighbors(map, settlement.position).filter((p) => inBounds(map, p));

/** Uma aldeia fica na costa: navios podem comerciar com ela. */
export const isCoastalSettlement = (map: GameMap, settlement: Settlement): boolean =>
  neighbors(map, settlement.position).some((p) => isWaterAt(map, p));
