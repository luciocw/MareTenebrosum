/**
 * Equilíbrio das batalhas de colônia: roda cada cenário com várias seeds
 * (posicionamento automático dos dois lados) e mostra vitórias do ataque e duração média.
 * Uso:
 *   node --experimental-strip-types scripts/battles.ts [seeds]
 */
import {
  addUnit,
  autoResolve,
  declareWar,
  foundColony,
  initialDiplomacy,
  newPlayer,
  replaceColony,
  setupBattle,
  TICKS_PER_SECOND,
  type GameState,
  type Position
} from "../src/index.ts";
import { mapFromRows } from "../src/testing.ts";

interface Scenario {
  readonly name: string;
  readonly attackers: number;
  readonly defenders: number;
  readonly stockade: boolean;
  readonly fortified: boolean;
  readonly crown: boolean;
  readonly artillery?: number;
}

const SCENARIOS: readonly Scenario[] = [
  { name: "2 contra 1", attackers: 2, defenders: 1, stockade: false, fortified: false, crown: false },
  { name: "2 contra 1 fortificado", attackers: 2, defenders: 1, stockade: false, fortified: true, crown: false },
  { name: "3 contra 2", attackers: 3, defenders: 2, stockade: false, fortified: false, crown: false },
  { name: "3 contra 2 com paliçada", attackers: 3, defenders: 2, stockade: true, fortified: false, crown: false },
  { name: "4 contra 2 com paliçada", attackers: 4, defenders: 2, stockade: true, fortified: true, crown: false },
  { name: "5 contra 2 com paliçada", attackers: 5, defenders: 2, stockade: true, fortified: true, crown: false },
  { name: "6 contra 2 com paliçada", attackers: 6, defenders: 2, stockade: true, fortified: true, crown: false },
  { name: "3 + 1 canhão contra 2 c/ paliçada", attackers: 3, defenders: 2, stockade: true, fortified: true, crown: false, artillery: 1 },
  { name: "3 + 2 canhões contra 2 c/ paliçada", attackers: 3, defenders: 2, stockade: true, fortified: true, crown: false, artillery: 2 },
  { name: "Rei: 4 regulares contra 3", attackers: 4, defenders: 3, stockade: true, fortified: true, crown: true },
  { name: "Rei: 5 regulares contra 3", attackers: 5, defenders: 3, stockade: true, fortified: true, crown: true },
  { name: "Rei: 6 regulares contra 3", attackers: 6, defenders: 3, stockade: true, fortified: true, crown: true }
];

const COLONY: Position = { x: 4, y: 4 };
const ROWS = Array.from({ length: 9 }, () => ".........");

const build = (scenario: Scenario, seed: number): { state: GameState; colonyId: string; attackers: string[] } => {
  const map = mapFromRows(ROWS);
  const explored = map.tiles.map(() => 1);
  const empty: GameState = {
    version: 28,
    campaign: "americas",
    roads: [],
    plowed: [],
    seed,
    turn: 1,
    year: 1492,
    map,
    players: [
      { ...newPlayer("p1", { nation: "portugal", explored }), crown: scenario.crown },
      newPlayer("ai1", { nation: "england", explored }, true)
    ],
    currentPlayerId: "ai1",
    units: [],
    nextUnitId: 1,
    colonies: [],
    nextColonyId: 1,
    settlements: [],
    diplomacy: initialDiplomacy(["p1", "ai1"]),
    outcome: null,
    reports: [],
    rumors: [],
    mode: { kind: "campaign" }
  };
  const war = declareWar(empty, "p1", "ai1");
  if (!war.ok) throw new Error(war.error);
  const founder = addUnit(war.state, { kind: "colonist", owner: "ai1", position: COLONY });
  const founded = foundColony({ ...founder.state, currentPlayerId: "ai1" }, founder.unitId);
  if (!founded.ok) throw new Error(founded.error);
  const colonyId = founded.state.colonies[0]?.id ?? "";
  let state: GameState = scenario.stockade
    ? replaceColony(founded.state, colonyId, (c) => ({ ...c, buildings: { ...c.buildings, stockade: 1 } }))
    : founded.state;
  for (let i = 0; i < scenario.defenders; i++) {
    const added = addUnit(state, { kind: "soldier", owner: "ai1", position: COLONY });
    state = { ...added.state, units: added.state.units.map((u) => (u.id === added.unitId ? { ...u, fortified: scenario.fortified } : u)) };
  }
  const attackers: string[] = [];
  for (let i = 0; i < scenario.attackers + (scenario.artillery ?? 0); i++) {
    const kind = i < scenario.attackers ? "soldier" : "artillery";
    const added = addUnit(state, { kind, owner: "p1", position: { x: 3 + (i % 3), y: 3 } });
    state = added.state;
    attackers.push(added.unitId);
  }
  return { state: { ...state, currentPlayerId: "p1" }, colonyId, attackers };
};

const runScenario = (scenario: Scenario, seeds: number): string => {
  let wins = 0;
  let ticks = 0;
  const ends = new Map<string, number>();
  let orders = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const { state, colonyId, attackers } = build(scenario, seed);
    const setup = setupBattle(state, attackers, colonyId);
    if (setup === null) continue;
    const record = autoResolve(setup);
    if (record.result.winner === "attack") wins++;
    if (process.env.DETAIL !== undefined) ends.set(record.result.end, (ends.get(record.result.end) ?? 0) + 1);
    if (process.env.DETAIL !== undefined) orders += record.orders.length;
    ticks += record.result.ticks;
  }
  const rate = Math.round((wins * 100) / seeds);
  const seconds = Math.round(ticks / seeds / TICKS_PER_SECOND);
  const detail = process.env.DETAIL === undefined ? "" : `   ${JSON.stringify(Object.fromEntries(ends))} ordens/batalha ${(orders / seeds).toFixed(1)}`;
  return `${scenario.name.padEnd(30)} ataque vence ${String(rate).padStart(3)}%   duração média ${seconds}s${detail}`;
};

const seeds = Number(process.argv[2] ?? 200);
for (const scenario of SCENARIOS) console.log(runScenario(scenario, seeds));
