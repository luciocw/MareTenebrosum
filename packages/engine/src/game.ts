import { generateRumors } from "./rumors.ts";
import { CAMPAIGN_INFO, CAMPAIGNS, type CampaignId } from "./campaigns.ts";
import { initialDiplomacy } from "./diplomacy.ts";
import { newPlayer } from "./europe.ts";
import { emptyExplored, revealAllUnits } from "./fog.ts";
import { generateMap, startingSeaPosition } from "./generate.ts";
import { generateSettlements } from "./natives.ts";
import { hashToUnit } from "./rng.ts";
import { isFastPace, type NationId } from "./rules.ts";
import type { GameMode, GameState, GamePace } from "./types.ts";
import { addUnit } from "./units.ts";

export const DEFAULT_MAP_WIDTH = 40;
export const DEFAULT_MAP_HEIGHT = 56;

export const HUMAN_PLAYER_ID = "p1";

/** Escolhe os rivais de forma reproduzível pela seed, sem repetir a nação do jogador. */
export const pickRivals = (seed: number, human: NationId, campaign: CampaignId = "americas"): NationId[] => {
  const { rivalPool, rivalCount } = CAMPAIGN_INFO[campaign];
  return rivalPool
    .filter((nation) => nation !== human)
    .map((nation, i) => ({ nation, order: hashToUnit(seed, i, 77) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, rivalCount)
    .map(({ nation }) => nation);
};

export interface NewGameOptions {
  readonly seed: number;
  readonly nation: NationId;
  /** Continente e época; Américas se não for informado. */
  readonly campaign?: CampaignId;
  readonly width?: number;
  readonly height?: number;
  /** Partida completa (padrão) ou expedição curta. */
  readonly mode?: GameMode;
  /** Nação do segundo jogador, no modo de dois jogadores no mesmo aparelho. */
  readonly secondNation?: NationId;
  /** Ritmo: normal (padrão) ou rápido. */
  readonly pace?: GamePace;
}

/** Id do segundo jogador humano. */
export const SECOND_PLAYER_ID = "p2";

/** Ouro a mais para cada jogador no ritmo rápido. */
export const FAST_EXTRA_GOLD = 1000;

/** Turnos de uma expedição. */
export const EXPEDITION_TURNS = 40;

/** Transforma o texto do dia ("2026-12-09") num número, sempre o mesmo para o mesmo dia. */
const hashText = (text: string): number => {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  return (hash >>> 0) % 2 ** 31;
};

/** Desafio do dia: a mesma seed, campanha e nação para todo mundo naquele dia. */
export const dailyChallenge = (day: string): { readonly seed: number; readonly campaign: CampaignId; readonly nation: NationId; readonly mode: GameMode } => {
  const seed = hashText(`mare-tenebrosum:${day}`);
  const campaign = CAMPAIGNS[seed % CAMPAIGNS.length] ?? "americas";
  const nations = CAMPAIGN_INFO[campaign].nations;
  const nation = nations[Math.floor(seed / 7) % nations.length] ?? "portugal";
  return { seed, campaign, nation, mode: { kind: "expedition", turns: EXPEDITION_TURNS, daily: day } };
};

/**
 * Nova partida: o jogador começa em alto-mar com uma caravela
 * levando um colono e um soldado.
 */
export const createGame = (options: NewGameOptions): GameState => {
  const campaign = options.campaign ?? "americas";
  const info = CAMPAIGN_INFO[campaign];
  const map = generateMap({
    width: options.width ?? DEFAULT_MAP_WIDTH,
    height: options.height ?? DEFAULT_MAP_HEIGHT,
    seed: options.seed,
    shape: info.shape,
    climate: info.climate
  });

  const second = options.secondNation ?? null;
  // Com dois jogadores, uma rival a menos: o segundo jogador ocupa a vaga dela.
  const rivals = pickRivals(options.seed, options.nation, campaign)
    .filter((nation) => nation !== second)
    .slice(0, second === null ? info.rivalCount : Math.max(1, info.rivalCount - 1));
  const rivalIds = rivals.map((_, i) => `ai${i + 1}`);
  const initial: GameState = {
    version: 33,
    campaign,
    roads: [],
    plowed: [],
    seed: options.seed,
    turn: 1,
    year: info.startYear,
    map,
    players: [
      newPlayer(HUMAN_PLAYER_ID, { nation: options.nation, explored: emptyExplored(map) }),
      ...(second === null ? [] : [newPlayer(SECOND_PLAYER_ID, { nation: second, explored: emptyExplored(map) })]),
      ...rivals.map((nation, i) => newPlayer(rivalIds[i] ?? `ai${i + 1}`, { nation, explored: emptyExplored(map) }, true))
    ],
    currentPlayerId: HUMAN_PLAYER_ID,
    units: [],
    nextUnitId: 1,
    colonies: [],
    nextColonyId: 1,
    settlements: generateSettlements(map, options.seed, startingSeaPosition(map), campaign),
    razed: [],
    diplomacy: initialDiplomacy([HUMAN_PLAYER_ID, ...(second === null ? [] : [SECOND_PLAYER_ID]), ...rivalIds]),
    outcome: null,
    reports: [],
    rumors: [],
    mode: options.mode ?? { kind: "campaign" },
    pace: options.pace ?? "normal",
    pendingBattles: []
  };

  const start = startingSeaPosition(map);
  const ship = addUnit(initial, { kind: "caravel", owner: HUMAN_PLAYER_ID, position: start });
  const colonist = addUnit(ship.state, {
    kind: "colonist",
    owner: HUMAN_PLAYER_ID,
    position: start,
    carriedBy: ship.unitId
  });
  const soldier = addUnit(colonist.state, {
    kind: "soldier",
    owner: HUMAN_PLAYER_ID,
    position: start,
    carriedBy: ship.unitId
  });

  // Rivais (e o segundo jogador, se houver) chegam mais ao norte e mais ao sul, com a mesma frota inicial.
  const rivalStarts = [Math.floor(map.height * 0.22), Math.floor(map.height * 0.78)];
  const others = second === null ? rivalIds : [SECOND_PLAYER_ID, ...rivalIds];
  const withRivals = others.reduce((acc, id, i) => {
    const position = { x: map.width - 2, y: rivalStarts[i] ?? start.y };
    const rivalShip = addUnit(acc, { kind: "caravel", owner: id, position });
    const rivalColonist = addUnit(rivalShip.state, { kind: "colonist", owner: id, position, carriedBy: rivalShip.unitId });
    const rivalSoldier = addUnit(rivalColonist.state, { kind: "soldier", owner: id, position, carriedBy: rivalShip.unitId });
    return revealAllUnits(rivalSoldier.state, id);
  }, soldier.state);

  // Ritmo rápido: todos começam com o dobro do ouro, para comprar o primeiro colono logo.
  const funded = isFastPace(withRivals) ? { ...withRivals, players: withRivals.players.map((p) => ({ ...p, gold: p.gold + FAST_EXTRA_GOLD })) } : withRivals;
  const settled = { ...funded, rumors: generateRumors(map, options.seed, funded.settlements, start) };
  return revealAllUnits(settled, HUMAN_PLAYER_ID);
};
