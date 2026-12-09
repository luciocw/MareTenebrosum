/**
 * Simulação IA contra IA para medir a fome: quantas colônias passam fome,
 * quando, e quantos colonos morrem. O jogador "humano" também é jogado pela IA. Uso:
 *   node --experimental-strip-types scripts/famine.ts [partidas] [turnos] [campanha] [descuidado]
 * Com "descuidado", o jogador põe metade dos colonos de cada colônia nas oficinas, sem olhar
 * a comida — como faz quem está aprendendo. Só as colônias dele entram na conta.
 */
import {
  assignWork,
  CAMPAIGN_INFO,
  CAMPAIGNS,
  createGame,
  endTurn,
  foodForecast,
  runAiTurn,
  workersOf,
  type BuildingKind,
  type CampaignId,
  type GameState
} from "../src/index.ts";

interface Result {
  readonly colonies: number;
  readonly starvedColonies: number;
  readonly deaths: number;
  readonly youngDeaths: number;
  readonly firstFamineTurn: number | null;
  readonly warnedTurns: number;
  readonly people: number;
  /** Turnos de aviso (fome prevista em até 5 turnos) antes de cada morte. */
  readonly warnings: readonly number[];
}

/** Colônia "jovem": até este número de turnos depois de fundada. */
const YOUNG = 20;

const careless = process.argv[5] === "descuidado";
const SHOPS: readonly BuildingKind[] = ["carpenter", "townHall"];

/** Jogador descuidado: metade dos colonos de cada colônia vai para a carpintaria e o paço. */
const carelessLayout = (state: GameState, owner: string): GameState => {
  let current = state;
  for (const colony of current.colonies.filter((c) => c.owner === owner)) {
    const workers = workersOf(current, colony.id);
    const inside = workers.filter((u) => u.work?.job.kind === "building").length;
    const fields = workers.filter((u) => u.work?.job.kind === "tile");
    for (const worker of fields.slice(0, Math.max(0, Math.floor(workers.length / 2) - inside))) {
      for (const building of SHOPS) {
        const moved = assignWork(current, worker.id, colony.id, { kind: "building", building });
        if (moved.ok) {
          current = moved.state;
          break;
        }
      }
    }
  }
  return current;
};

const play = (campaign: CampaignId, seed: number, turns: number): Result => {
  const nation = CAMPAIGN_INFO[campaign].nations[0] ?? "portugal";
  let state: GameState = createGame({ seed, nation, campaign });
  const foundedAt = new Map<string, number>();
  const starved = new Set<string>();
  let deaths = 0;
  let youngDeaths = 0;
  let warnedTurns = 0;
  let firstFamineTurn: number | null = null;
  const warnedSince = new Map<string, number>();
  const warnings: number[] = [];
  const humanId = state.players.find((p) => !p.ai)?.id ?? "p1";
  const counted = (owner: string): boolean => !careless || owner === humanId;
  for (let i = 0; i < turns && state.outcome === null; i++) {
    if (careless) state = carelessLayout(state, humanId);
    for (const colony of state.colonies) if (!foundedAt.has(colony.id)) foundedAt.set(colony.id, state.turn);
    const before = new Map(state.colonies.map((c) => [c.id, workersOf(state, c.id).length]));
    for (const colony of state.colonies) {
      const forecast = foodForecast(state, colony);
      const warned = forecast.starvesIn !== null && forecast.starvesIn <= 5;
      if (warned && counted(colony.owner)) warnedTurns++;
      if (!warned) warnedSince.delete(colony.id);
      else if (!warnedSince.has(colony.id)) warnedSince.set(colony.id, state.turn);
    }
    state = runAiTurn(state).state;
    state = endTurn(state);
    // Um colono a menos e o armazém sem comida: morte por fome.
    for (const colony of state.colonies) {
      const was = before.get(colony.id);
      const now = workersOf(state, colony.id).length;
      if (was === undefined || now >= was || (colony.storage.food ?? 0) > 0 || !counted(colony.owner)) continue;
      const lost = was - now;
      warnings.push(state.turn - (warnedSince.get(colony.id) ?? state.turn));
      deaths += lost;
      starved.add(colony.id);
      if (state.turn - (foundedAt.get(colony.id) ?? 0) <= YOUNG) youngDeaths += lost;
      firstFamineTurn ??= state.turn;
    }
  }
  return {
    colonies: state.colonies.filter((c) => counted(c.owner)).length,
    starvedColonies: starved.size,
    deaths,
    youngDeaths,
    firstFamineTurn,
    warnedTurns,
    people: state.units.filter((u) => u.work !== null && counted(u.owner)).length,
    warnings
  };
};

const games = Number(process.argv[2] ?? "4");
const turns = Number(process.argv[3] ?? "150");
const only = process.argv[4];
const campaigns = CAMPAIGNS.filter((c) => only === undefined || only === "all" || c === only);
for (const campaign of campaigns) {
  const results: Result[] = [];
  for (let seed = 1; seed <= games; seed++) results.push(play(campaign, seed * 7919, turns));
  if (process.env["SIM_TABLE"] === "1") console.table(results);
  const sum = (pick: (r: Result) => number): number => results.reduce((total, r) => total + pick(r), 0);
  console.log(
    `${campaign}: ` +
      JSON.stringify({
        partidas: results.length,
        turnos: turns,
        colonias: sum((r) => r.colonies),
        coloniasComFome: sum((r) => r.starvedColonies),
        mortes: sum((r) => r.deaths),
        mortesEmColoniasJovens: sum((r) => r.youngDeaths),
        primeiraFome: results.map((r) => r.firstFamineTurn),
        colonosNoFim: sum((r) => r.people),
        turnosDeAvisoAntesDaMorte: results.flatMap((r) => r.warnings)
      })
  );
}
