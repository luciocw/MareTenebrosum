import { generateRumors } from "./rumors.ts";
import { CAMPAIGN_INFO, type CampaignId } from "./campaigns.ts";
import { initialDiplomacy } from "./diplomacy.ts";
import { newPlayer } from "./europe.ts";
import { emptyExplored, revealAllUnits } from "./fog.ts";
import { generateMap, startingSeaPosition } from "./generate.ts";
import { generateSettlements } from "./natives.ts";
import { hashToUnit } from "./rng.ts";
import type { NationId } from "./rules.ts";
import type { GameState } from "./types.ts";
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
}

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

  const rivals = pickRivals(options.seed, options.nation, campaign);
  const rivalIds = rivals.map((_, i) => `ai${i + 1}`);
  const initial: GameState = {
    version: 22,
    campaign,
    roads: [],
    plowed: [],
    seed: options.seed,
    turn: 1,
    year: info.startYear,
    map,
    players: [
      newPlayer(HUMAN_PLAYER_ID, { nation: options.nation, explored: emptyExplored(map) }),
      ...rivals.map((nation, i) => newPlayer(rivalIds[i] ?? `ai${i + 1}`, { nation, explored: emptyExplored(map) }, true))
    ],
    currentPlayerId: HUMAN_PLAYER_ID,
    units: [],
    nextUnitId: 1,
    colonies: [],
    nextColonyId: 1,
    settlements: generateSettlements(map, options.seed, startingSeaPosition(map), campaign),
    diplomacy: initialDiplomacy([HUMAN_PLAYER_ID, ...rivalIds]),
    outcome: null,
    reports: [],
    rumors: []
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

  // Rivais chegam mais ao norte e mais ao sul, com a mesma frota inicial.
  const rivalStarts = [Math.floor(map.height * 0.22), Math.floor(map.height * 0.78)];
  const withRivals = rivalIds.reduce((acc, id, i) => {
    const position = { x: map.width - 2, y: rivalStarts[i] ?? start.y };
    const rivalShip = addUnit(acc, { kind: "caravel", owner: id, position });
    const rivalColonist = addUnit(rivalShip.state, { kind: "colonist", owner: id, position, carriedBy: rivalShip.unitId });
    const rivalSoldier = addUnit(rivalColonist.state, { kind: "soldier", owner: id, position, carriedBy: rivalShip.unitId });
    return revealAllUnits(rivalSoldier.state, id);
  }, soldier.state);

  const settled = { ...withRivals, rumors: generateRumors(map, options.seed, withRivals.settlements, start) };
  return revealAllUnits(settled, HUMAN_PLAYER_ID);
};
