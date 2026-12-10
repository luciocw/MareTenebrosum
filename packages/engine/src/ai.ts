/**
 * IA das potências rivais: regras simples e legíveis ("se acontece X, faz Y").
 * Roda com currentPlayerId apontando para a nação da IA, reaproveitando as
 * mesmas ações do jogador humano — a IA não trapaceia nas regras de movimento.
 */
import { attack, combatEvent, enemiesAt } from "./combat.ts";
import {
  isCoastal,
  assignWork,
  buildableOptions,
  foundColony,
  foundColonyBlocker,
  setConstruction,
  visitorsOf,
  workersOf
} from "./colony.ts";
import { atWar, treatyPartnerAt } from "./diplomacy.ts";
import {
  addAmounts,
  amountOf,
  BUILDING_INFO,
  BUILDINGS,
  buildingLevel,
  defaultTileGood,
  FOOD_PER_COLONIST,
  GOODS,
  goodAmount,
  tileYield,
  type BuildingKind
} from "./economy.ts";
import { FIXED_PRICES, updatePlayer, RECRUIT_PRICE_STEP } from "./europe.ts";
import { chebyshevDistance, inBounds, isAdjacent, isWaterAt, neighbors, positionOf, samePosition, terrainAt, tileIndex } from "./map.ts";
import { isExplored } from "./fog.ts";
import { bidPrice } from "./market.ts";
import { boardShip, isForeignOccupied, moveAlongPath, moveUnit } from "./movement.ts";
import { settlementAt } from "./natives.ts";
import { colonyProduction } from "./production.ts";
import { hashToUnit } from "./rng.ts";
import { hasNationBonus, UNIT_INFO } from "./rules.ts";
import type { Colony, GameEvent, GameState, Job, PlayerId, Position, Unit } from "./types.ts";
import { addUnit, cargoOf, findUnit, freeSlots } from "./units.ts";

/** Ordem de obras preferida pela IA. */
const AI_BUILD_ORDER: readonly BuildingKind[] = ["stockade", "docks", "warehouse", "carpenter", "blacksmith", "armory"];
/** A cada quantos turnos a IA recruta um colono (simulando a viagem à Europa). */
export const AI_RECRUIT_TURNS = 4;
/** Quantos colonos a IA põe numa colônia antes de mandar os próximos fundarem outra. */
const AI_COLONY_SIZE = 4;
/** Depois do teto de colônias, até quantos colonos cada uma recebe; o que passa disso vai embora. */
export const AI_GROWN_COLONY_SIZE = 8;
/** Estoque que a IA guarda antes de vender o excedente. */
const AI_KEEP = 30;

const BAD_SITES = new Set(["mountains", "desert", "tundra", "marsh"]);

const goodSite = (state: GameState, position: Position): boolean => {
  const terrain = terrainAt(state.map, position);
  return terrain !== null && !BAD_SITES.has(terrain);
};

/** Distância mínima entre duas colônias da mesma IA, para não disputarem os mesmos tiles. */
const AI_SITE_SPACING = 4;
/** Turno a partir do qual a IA ainda sem colônia aceita qualquer lugar razoável. */
const AI_FIRST_COLONY_DEADLINE = 6;
/** Até quantos passos a pé um colono procura lugar antes de pedir o navio. */
const AI_SEARCH_RADIUS = 8;
/** Teto de colônias de cada rival: depois disso, os novos colonos reforçam as que existem. */
export const AI_MAX_COLONIES = 10;
/** Até onde a fragata da IA vai atrás de um navio inimigo. */
const AI_HUNT_RANGE = 8;
/** Ouro mínimo para a IA comprar uma fragata em guerra. */
const AI_FRIGATE_GOLD = 6000;
/** A partir deste turno as rivais podem pôr corsários no mar. */
const AI_PRIVATEER_TURN = 30;

/** Lugar bom e livre para uma colônia nova, longe das que já existem. */
const freshSite = (state: GameState, owner: PlayerId, position: Position): boolean =>
  !isWaterAt(state.map, position) &&
  goodSite(state, position) &&
  settlementAt(state, position) === null &&
  !isForeignOccupied(state, owner, position) &&
  state.colonies.every((c) => chebyshevDistance(c.position, position) >= (c.owner === owner ? AI_SITE_SPACING : 3)) &&
  state.settlements.every((s) => chebyshevDistance(s.position, position) >= 2);

/** Existe um lugar novo alcançável a pé, sem atravessar água? Busca em largura limitada. */
const siteOnFoot = (state: GameState, owner: PlayerId, from: Position): boolean => {
  const seen = new Set<number>([tileIndex(state.map, from)]);
  let frontier: Position[] = [from];
  for (let depth = 0; depth < AI_SEARCH_RADIUS && frontier.length > 0; depth++) {
    const next: Position[] = [];
    for (const position of frontier) {
      for (const neighbor of neighbors(state.map, position)) {
        const index = tileIndex(state.map, neighbor);
        if (seen.has(index) || isWaterAt(state.map, neighbor) || settlementAt(state, neighbor) !== null) continue;
        seen.add(index);
        if (freshSite(state, owner, neighbor)) return true;
        next.push(neighbor);
      }
    }
    frontier = next;
  }
  return false;
};

/** Colonos parados numa colônia costeira esperando o navio. */
const waitingAt = (state: GameState, colony: Colony): Unit[] =>
  state.units.filter(
    (u) =>
      u.owner === colony.owner &&
      u.kind === "colonist" &&
      u.work === null &&
      u.carriedBy === null &&
      u.europe === null &&
      samePosition(u.position, colony.position)
  );

/** Tile de água ao lado do lugar novo mais próximo do navio, para levar colonos. */
const ferryTarget = (state: GameState, ship: Unit): Position | null => {
  let best: { water: Position; distance: number } | null = null;
  for (let index = 0; index < state.map.tiles.length; index++) {
    const site = positionOf(state.map, index);
    if (!isExplored(state, ship.owner, site) || !freshSite(state, ship.owner, site)) continue;
    const water = neighbors(state.map, site).find((p) => isWaterAt(state.map, p) && isExplored(state, ship.owner, p));
    if (water === undefined) continue;
    const distance = chebyshevDistance(water, ship.position);
    if (best === null || distance < best.distance) best = { water, distance };
  }
  return best?.water ?? null;
};

/**
 * Navio da IA:
 * - vazio: vai à colônia costeira onde há colonos esperando e os embarca;
 * - com passageiros: leva-os a um lugar novo da costa e desembarca.
 * Na primeira viagem (ainda sem colônias), desembarca na primeira terra boa a oeste.
 */
const runShip = (state: GameState, ship: Unit): GameState => {
  let current = pickUpWaiting(state, ship);
  const settled = current.colonies.some((c) => c.owner === ship.owner);
  for (let step = 0; step < 6; step++) {
    const live = findUnit(current, ship.id);
    if (live === null || live.movesLeft <= 0) break;
    const passengers = cargoOf(current, live.id);
    if (passengers.length === 0) break;

    const landings = neighbors(current.map, live.position).filter(
      (p) =>
        !isWaterAt(current.map, p) &&
        settlementAt(current, p) === null &&
        !isForeignOccupied(current, live.owner, p) &&
        enemiesAt(current, p, live.owner).length === 0 &&
        (!settled || freshSite(current, live.owner, p))
    );
    const landing = landings.find((p) => goodSite(current, p)) ?? landings[0];
    if (landing !== undefined) {
      for (const passenger of passengers) {
        const result = moveUnit(current, passenger.id, landing);
        if (result.ok) current = result.state;
      }
      break;
    }

    if (settled) {
      // Sem lugar conhecido: explora a borda do que já foi visto.
      const target = ferryTarget(current, live) ?? explorationTarget(current, live);
      if (target !== null) {
        const sailed = moveAlongPath(current, live.id, target);
        if (sailed.ok) return sailed.state;
      }
    }

    // Segue para oeste, desviando para norte ou sul quando bloqueado.
    const order: Position[] = [
      { x: live.position.x - 1, y: live.position.y },
      { x: live.position.x - 1, y: live.position.y - 1 },
      { x: live.position.x - 1, y: live.position.y + 1 },
      { x: live.position.x, y: live.position.y - 1 },
      { x: live.position.x, y: live.position.y + 1 }
    ];
    const next = order.find((p) => inBounds(current.map, p) && moveUnit(current, live.id, p).ok);
    if (next === undefined) break;
    const moved = moveUnit(current, live.id, next);
    if (!moved.ok) break;
    current = moved.state;
  }
  return current;
};

/** Água conhecida mais próxima que faz fronteira com o desconhecido. */
const explorationTarget = (state: GameState, ship: Unit): Position | null => {
  let best: { water: Position; distance: number } | null = null;
  for (let index = 0; index < state.map.tiles.length; index++) {
    const water = positionOf(state.map, index);
    if (!isWaterAt(state.map, water) || !isExplored(state, ship.owner, water) || samePosition(water, ship.position)) continue;
    if (!neighbors(state.map, water).some((p) => !isExplored(state, ship.owner, p))) continue;
    const distance = chebyshevDistance(water, ship.position);
    if (best === null || distance < best.distance) best = { water, distance };
  }
  return best?.water ?? null;
};

/** Navio vazio: busca colonos que esperam numa colônia costeira e os embarca. */
const pickUpWaiting = (state: GameState, ship: Unit): GameState => {
  if (cargoOf(state, ship.id).length > 0) return state;
  const ports = state.colonies
    .filter((c) => c.owner === ship.owner && isCoastal(state, c) && waitingAt(state, c).length > 0)
    .sort((a, b) => chebyshevDistance(a.position, ship.position) - chebyshevDistance(b.position, ship.position));
  const port = ports[0];
  if (port === undefined) return state;
  let current = state;
  if (!samePosition(ship.position, port.position)) {
    const sailed = moveAlongPath(current, ship.id, port.position);
    if (!sailed.ok) return state;
    current = sailed.state;
  }
  const docked = findUnit(current, ship.id);
  if (docked === null || !samePosition(docked.position, port.position)) return current;
  for (const colonist of waitingAt(current, port)) {
    const live = findUnit(current, ship.id);
    if (live === null || freeSlots(current, live) <= 0) break;
    const boarded = boardShip(current, colonist.id, ship.id);
    if (boarded.ok) current = boarded.state;
  }
  return current;
};

/**
 * Vai para a menor colônia própria que ainda tem trabalho e fica nela.
 * Sem trabalho em nenhuma, o colono vai embora da terra: a IA não guarda gente parada.
 */
const joinSmallestColony = (state: GameState, unit: Unit): GameState => {
  const smallest = state.colonies
    .filter((c) => c.owner === unit.owner && hasRoom(state, c))
    .sort((a, b) => workersOf(state, a.id).length - workersOf(state, b.id).length || chebyshevDistance(a.position, unit.position) - chebyshevDistance(b.position, unit.position))[0];
  if (smallest === undefined) return { ...state, units: state.units.filter((u) => u.id !== unit.id) };
  if (samePosition(smallest.position, unit.position)) return assignNewcomer(state, smallest, unit);
  const walked = moveAlongPath(state, unit.id, smallest.position);
  return walked.ok ? walked.state : state;
};

/** Colono livre: funda colônia num bom lugar ou anda até achar um. */
const runSettler = (state: GameState, unit: Unit): GameState => {
  // Sem nenhuma colônia depois de alguns turnos, a primeira serve em qualquer terreno que não seja montanha.
  const desperate = !state.colonies.some((c) => c.owner === unit.owner) && state.turn >= AI_FIRST_COLONY_DEADLINE;
  const acceptable =
    treatyPartnerAt(state, unit.owner, unit.position) === null &&
    (goodSite(state, unit.position) || (desperate && terrainAt(state.map, unit.position) !== "mountains"));
  const ownCount = state.colonies.filter((c) => c.owner === unit.owner).length;
  // Com colônias demais, a IA para de se espalhar e engrossa as que já tem (deixa espaço no mapa).
  if (ownCount >= AI_MAX_COLONIES) return joinSmallestColony(state, unit);
  if (foundColonyBlocker(state, unit.id) === null && acceptable) {
    const founded = foundColony(state, unit.id);
    if (founded.ok) return founded.state;
  }
  const colonyHere = state.colonies.find((c) => c.owner === unit.owner && samePosition(c.position, unit.position));
  if (colonyHere !== undefined && workersOf(state, colonyHere.id).length < AI_COLONY_SIZE) {
    const assigned = assignNewcomer(state, colonyHere, unit);
    // Sem trabalho possível (terra pouca ou ocupada): sai para fundar outra colônia.
    if (assigned !== state) return assigned;
  }

  // Colônia cheia ou longe de casa: sai em busca de um lugar novo, afastando-se das colônias próprias.
  const own = state.colonies.filter((c) => c.owner === unit.owner);
  // Sem lugar novo a pé (ilha pequena, costa tomada): espera o navio numa colônia costeira.
  if (own.length > 0 && !siteOnFoot(state, unit.owner, unit.position)) {
    const port = own
      .filter((c) => isCoastal(state, c))
      .sort((a, b) => chebyshevDistance(a.position, unit.position) - chebyshevDistance(b.position, unit.position))[0];
    if (port === undefined || samePosition(port.position, unit.position)) return state;
    const walked = moveAlongPath(state, unit.id, port.position);
    return walked.ok ? walked.state : state;
  }
  const distanceHome = (p: Position): number => Math.min(99, ...own.map((c) => chebyshevDistance(c.position, p)));
  const options = neighbors(state.map, unit.position)
    .filter((p) => !isWaterAt(state.map, p) && settlementAt(state, p) === null && !isForeignOccupied(state, unit.owner, p))
    .sort((a, b) => distanceHome(b) - distanceHome(a) || Number(goodSite(state, b)) - Number(goodSite(state, a)));
  if (own.length > 0) {
    const pickFar = options[0];
    if (pickFar === undefined) return state;
    const movedFar = moveUnit(state, unit.id, pickFar);
    return movedFar.ok ? movedFar.state : state;
  }
  const pick = options[Math.floor(hashToUnit(state.seed, state.turn, unit.position.x, unit.position.y) * options.length)];
  if (pick === undefined) return state;
  const moved = moveUnit(state, unit.id, pick);
  return moved.ok ? moved.state : state;
};

/** Colono novo na colônia: comida primeiro, depois madeira e carpintaria. */
const assignNewcomer = (state: GameState, colony: Colony, unit: Unit): GameState => {
  const job = openJob(state, colony);
  if (job === null) return state;
  const assigned = assignWork(state, unit.id, colony.id, job);
  return assigned.ok ? assigned.state : state;
};

/** A colônia ainda recebe gente: está abaixo do tamanho final e tem trabalho para dar. */
const hasRoom = (state: GameState, colony: Colony): boolean =>
  workersOf(state, colony.id).length < AI_GROWN_COLONY_SIZE && openJob(state, colony) !== null;

/** Há vaga neste prédio da colônia? */
const buildingHasRoom = (state: GameState, colony: Colony, building: BuildingKind): boolean => {
  const slots = BUILDING_INFO[building].workerSlots;
  if (slots === 0 || buildingLevel(colony.buildings, building) < 1) return false;
  const inside = workersOf(state, colony.id).filter((w) => w.work?.job.kind === "building" && w.work.job.building === building);
  return inside.length < slots;
};

/**
 * O trabalho que a colônia tem para mais um colono, ou null se não cabe ninguém.
 * Primeiro a terra em volta; com a terra tomada, as oficinas — desde que a comida aguente mais uma boca.
 */
export const openJob = (state: GameState, colony: Colony): Job | null => {
  const food = amountOf(colonyProduction(state, colony).net, "food");
  const hungry = food < FOOD_PER_COLONIST;
  if (!hungry && amountOf(colony.storage, "lumber") >= 20 && buildingHasRoom(state, colony, "carpenter")) {
    return { kind: "building", building: "carpenter" };
  }
  const good = hungry ? "food" : "lumber";
  const best = neighbors(state.map, colony.position)
    .filter((p) => !isWaterAt(state.map, p))
    .filter((p) => !state.units.some((u) => u.work?.job.kind === "tile" && samePosition(u.work.job.position, p)))
    .map((p) => ({ p, terrain: terrainAt(state.map, p) }))
    .filter((t): t is { p: Position; terrain: NonNullable<ReturnType<typeof terrainAt>> } => t.terrain !== null)
    .sort((a, b) => tileYield(b.terrain, good) - tileYield(a.terrain, good))[0];
  if (best !== undefined) {
    const wanted = tileYield(best.terrain, good) > 0 ? good : defaultTileGood(best.terrain);
    if (tileYield(best.terrain, wanted) > 0) return { kind: "tile", position: best.p, good: wanted };
  }
  if (hungry) return null;
  const building = BUILDINGS.find((kind) => buildingHasRoom(state, colony, kind));
  return building === undefined ? null : { kind: "building", building };
};

/** Soldado: em guerra, ataca o inimigo mais próximo; em paz, guarda a colônia mais próxima. */
export const runWarrior = (state: GameState, unit: Unit, events: GameEvent[]): GameState => {
  const enemies = state.players.filter((p) => p.id !== unit.owner && atWar(state, unit.owner, p.id)).map((p) => p.id);
  if (enemies.length > 0) {
    const targets: Position[] = [
      ...state.colonies.filter((c) => enemies.includes(c.owner)).map((c) => c.position),
      ...state.units.filter((u) => enemies.includes(u.owner) && u.europe === null && u.carriedBy === null && u.work === null && UNIT_INFO[u.kind].domain === "land").map((u) => u.position)
    ];
    const nearest = targets.sort((a, b) => chebyshevDistance(a, unit.position) - chebyshevDistance(b, unit.position))[0];
    if (nearest !== undefined && chebyshevDistance(nearest, unit.position) <= 8) {
      if (chebyshevDistance(nearest, unit.position) === 1) {
        const fought = attack(state, unit.id, nearest);
        if (fought.ok) {
          events.push(combatEvent(unit.owner, fought.outcome));
          return fought.state;
        }
      }
      const approach = neighbors(state.map, nearest).sort((a, b) => chebyshevDistance(a, unit.position) - chebyshevDistance(b, unit.position))[0];
      if (approach !== undefined) {
        const moved = moveAlongPath(state, unit.id, approach);
        if (moved.ok) {
          const after = findUnit(moved.state, unit.id);
          if (after !== null && after.movesLeft > 0 && chebyshevDistance(after.position, nearest) === 1) {
            const fought = attack(moved.state, unit.id, nearest);
            if (fought.ok) {
              events.push(combatEvent(unit.owner, fought.outcome));
              return fought.state;
            }
          }
          return moved.state;
        }
      }
    }
  }
  const home = state.colonies
    .filter((c) => c.owner === unit.owner)
    .sort((a, b) => chebyshevDistance(a.position, unit.position) - chebyshevDistance(b.position, unit.position))[0];
  if (home === undefined || samePosition(home.position, unit.position)) return state;
  const moved = moveAlongPath(state, unit.id, home.position);
  return moved.ok ? moved.state : state;
};

/** Administra as colônias: obras, colonos parados e venda abstrata do excedente. */
const runColoniesAi = (state: GameState, playerId: PlayerId): GameState => {
  let current = state;
  for (const colony of current.colonies.filter((c) => c.owner === playerId)) {
    const live = current.colonies.find((c) => c.id === colony.id);
    if (live === undefined) continue;
    if (live.construction === null) {
      const next = AI_BUILD_ORDER.find((kind) => buildableOptions(live).includes(kind));
      if (next !== undefined) {
        const set = setConstruction(current, live.id, next);
        if (set.ok) current = set.state;
      }
    }
    for (const visitor of visitorsOf(current, live).filter((u) => u.kind === "colonist" && u.owner === playerId)) {
      if (workersOf(current, live.id).length < AI_COLONY_SIZE) current = assignNewcomer(current, live, visitor);
    }
    // Excedente vai para a Europa sem precisar de navio (abstração da IA).
    const player = current.players.find((p) => p.id === playerId);
    if (player === undefined) continue;
    let gold = 0;
    let storage = live.storage;
    for (const good of GOODS) {
      if (good === "food" || good === "tools" || good === "muskets" || good === "lumber") continue;
      const surplus = amountOf(storage, good) - AI_KEEP;
      if (surplus <= 0) continue;
      gold += surplus * bidPrice(player.market, good);
      storage = addAmounts(storage, goodAmount(good, -surplus));
    }
    current = { ...current, colonies: current.colonies.map((c) => (c.id === live.id ? { ...c, storage } : c)) };
    current = updatePlayer(current, playerId, (p) => ({ ...p, gold: p.gold + gold }));
  }
  return current;
};

/** Recruta um colono de tempos em tempos, se houver ouro e colônia para recebê-lo. */
const recruit = (state: GameState, playerId: PlayerId): GameState => {
  const player = state.players.find((p) => p.id === playerId);
  const colony = state.colonies.find((c) => c.owner === playerId);
  if (player === undefined || colony === undefined || player.gold < player.recruitPrice) return state;
  // Com o teto de colônias e todas cheias, não há onde pôr mais gente: guarda o ouro.
  const own = state.colonies.filter((c) => c.owner === playerId);
  if (own.length >= AI_MAX_COLONIES && !own.some((c) => hasRoom(state, c))) return state;
  // Recruta no ritmo normal, ou antes se o ouro estiver sobrando.
  if (state.turn % AI_RECRUIT_TURNS !== 0 && player.gold < player.recruitPrice * 2) return state;
  const paid = updatePlayer(state, playerId, (p) => ({ ...p, gold: p.gold - p.recruitPrice, recruitPrice: p.recruitPrice + RECRUIT_PRICE_STEP }));
  return addUnit(paid, { kind: "colonist", owner: playerId, position: colony.position }).state;
};

/** Fragata da IA: caça navios de quem está em guerra com ela. */
const runWarship = (state: GameState, ship: Unit, events: GameEvent[]): GameState => {
  // Corsário: só caça mercantes carregados de quem não é aliado; fragata: navios de quem está em guerra.
  const isPrey = (u: Unit): boolean =>
    ship.kind === "privateer"
      ? u.owner !== ship.owner && u.kind === "caravel" && Object.values(u.goods).some((amount) => amount > 0)
      : atWar(state, ship.owner, u.owner);
  const prey = state.units
    .filter(
      (u) =>
        UNIT_INFO[u.kind].domain === "sea" &&
        u.europe === null &&
        u.carriedBy === null &&
        isPrey(u) &&
        chebyshevDistance(u.position, ship.position) <= AI_HUNT_RANGE
    )
    .sort((a, b) => chebyshevDistance(a.position, ship.position) - chebyshevDistance(b.position, ship.position))[0];
  if (prey === undefined) return state;
  let current = state;
  if (!isAdjacent(ship.position, prey.position)) {
    const approach = neighbors(current.map, prey.position)
      .filter((p) => isWaterAt(current.map, p) && !isForeignOccupied(current, ship.owner, p))
      .sort((a, b) => chebyshevDistance(a, ship.position) - chebyshevDistance(b, ship.position))[0];
    if (approach === undefined) return state;
    const sailed = moveAlongPath(current, ship.id, approach);
    if (!sailed.ok) return state;
    current = sailed.state;
  }
  const live = findUnit(current, ship.id);
  if (live === null || live.movesLeft <= 0 || !isAdjacent(live.position, prey.position)) return current;
  const fought = attack(current, ship.id, prey.position);
  if (!fought.ok) return current;
  events.push(combatEvent(ship.owner, fought.outcome));
  return fought.state;
};

/** Em guerra e com ouro sobrando, a IA compra uma fragata (uma por vez). */
const buyWarship = (state: GameState, playerId: PlayerId): GameState => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || player.gold < AI_FRIGATE_GOLD) return state;
  const atWarWithSomeone = state.players.some((p) => atWar(state, playerId, p.id));
  const hasOne = state.units.some((u) => u.owner === playerId && u.kind === "frigate");
  const port = state.colonies.find((c) => c.owner === playerId && neighbors(state.map, c.position).some((p) => isWaterAt(state.map, p)));
  if (!atWarWithSomeone || hasOne || port === undefined) return state;
  const price = FIXED_PRICES.frigate ?? AI_FRIGATE_GOLD;
  const paid = updatePlayer(state, playerId, (p) => ({ ...p, gold: p.gold - price }));
  return addUnit(paid, { kind: "frigate", owner: playerId, position: port.position }).state;
};

/** Nações de corsários (bônus "raider") ou ricas compram um corsário de vez em quando. */
const buyPrivateer = (state: GameState, playerId: PlayerId): GameState => {
  const player = state.players.find((p) => p.id === playerId);
  if (player === undefined || state.turn < AI_PRIVATEER_TURN) return state;
  const eager = hasNationBonus(player.nation, "raider");
  if (player.gold < (eager ? AI_FRIGATE_GOLD / 2 : AI_FRIGATE_GOLD)) return state;
  const hasOne = state.units.some((u) => u.owner === playerId && u.kind === "privateer");
  const port = state.colonies.find((c) => c.owner === playerId && neighbors(state.map, c.position).some((p) => isWaterAt(state.map, p)));
  if (hasOne || port === undefined) return state;
  const price = FIXED_PRICES.privateer ?? AI_FRIGATE_GOLD;
  const paid = updatePlayer(state, playerId, (p) => ({ ...p, gold: p.gold - price }));
  return addUnit(paid, { kind: "privateer", owner: playerId, position: port.position }).state;
};

/** Um turno completo da IA. O estado chega com currentPlayerId = a nação da IA. */
export const runAiTurn = (state: GameState): { state: GameState; events: GameEvent[] } => {
  const playerId = state.currentPlayerId;
  const events: GameEvent[] = [];
  let current = state;
  const mine = (): Unit[] => current.units.filter((u) => u.owner === playerId && u.europe === null && u.work === null);

  for (const ship of mine().filter((u) => UNIT_INFO[u.kind].domain === "sea")) {
    current = ship.kind === "frigate" || ship.kind === "privateer" ? runWarship(current, ship, events) : runShip(current, ship);
  }
  for (const unit of mine().filter((u) => u.carriedBy === null && u.kind === "colonist")) {
    const live = findUnit(current, unit.id);
    if (live !== null && live.movesLeft > 0) current = runSettler(current, live);
  }
  // Soldado fortificado é guarda da colônia: fica onde está.
  for (const unit of mine().filter((u) => u.carriedBy === null && u.kind === "soldier" && !u.fortified)) {
    const live = findUnit(current, unit.id);
    if (live !== null && live.movesLeft > 0) current = runWarrior(current, live, events);
  }
  current = runColoniesAi(current, playerId);
  return { state: buyPrivateer(buyWarship(recruit(current, playerId), playerId), playerId), events };
};
