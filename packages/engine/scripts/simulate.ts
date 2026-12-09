/**
 * Simulações IA contra IA para o equilíbrio do fim de jogo (B7).
 * O jogador "humano" também é jogado pela IA. Uso:
 *   node --experimental-strip-types scripts/simulate.ts [partidas] [campanha]
 */
import {
  CAMPAIGN_INFO,
  CAMPAIGNS,
  chooseFather,
  createGame,
  declareIndependence,
  endTurn,
  nationRebelPercent,
  royalForceSize,
  assignWork,
  addUnit,
  workersOf,
  runAiTurn,
  score,
  type CampaignId,
  type GameState
} from "../src/index.ts";

interface Result {
  readonly campaign: CampaignId;
  readonly seed: number;
  readonly turns: number;
  readonly outcome: string;
  readonly colonies: number;
  readonly people: number;
  readonly fathers: number;
  readonly rebels: number;
  readonly declaredYear: number | null;
  readonly rebel50: number | null;
  readonly royal: number;
  readonly soldiers: number;
  readonly regularsLeft: number;
  readonly rivalsColonies: number;
  readonly score: number;
}

const human = (state: GameState) => state.players.find((p) => !p.ai);

const play = (campaign: CampaignId, seed: number, declareAt: number): Result => {
  const nation = CAMPAIGN_INFO[campaign].nations[0] ?? "portugal";
  let state = createGame({ seed, nation, campaign });
  let declaredYear: number | null = null;
  let royal = 0;
  let rebel50: number | null = null;
  for (let i = 0; i < 1000 && state.outcome === null; i++) {
    const me = human(state);
    if (me === undefined) break;
    if (me.chosenFather === null && me.fatherCandidates[0] !== undefined) {
      const chosen = chooseFather(state, me.fatherCandidates[0]);
      if (chosen.ok) state = chosen.state;
    }
    // Política de "estadista": um colono no paço a cada 3 da colônia (um jogador de verdade faz isso).
    if (state.turn % 5 === 0) {
      for (const colony of state.colonies.filter((c) => c.owner === me.id)) {
        const workers = workersOf(state, colony.id);
        const statesmen = workers.filter((u) => u.work?.job.kind === "building" && u.work.job.building === "townHall").length;
        const wanted = Math.min(3, Math.floor(workers.length / 3));
        const candidate = workers.find((u) => u.work?.job.kind === "building" && u.work.job.building !== "townHall");
        if (statesmen < wanted && candidate !== undefined) {
          const moved = assignWork(state, candidate.id, colony.id, { kind: "building", building: "townHall" });
          if (moved.ok) state = moved.state;
        }
      }
    }
    if (rebel50 === null && nationRebelPercent(state, me.id) >= 50) rebel50 = state.year;
    if (declaredYear === null && nationRebelPercent(state, me.id) >= declareAt) {
      royal = royalForceSize(state, me.id);
      // Jogador preparado: paliçada e N soldados fortificados em cada colônia antes de declarar.
      for (const colony of state.colonies.filter((c) => c.owner === me.id)) {
        state = { ...state, colonies: state.colonies.map((c) => (c.id === colony.id ? { ...c, buildings: { ...c.buildings, stockade: Math.max(1, c.buildings.stockade ?? 0) } } : c)) };
        for (let k = 0; k < guards; k++) {
          const added = addUnit(state, { kind: "soldier", owner: me.id, position: colony.position });
          state = { ...added.state, units: added.state.units.map((u) => (u.id === added.unitId ? { ...u, fortified: true } : u)) };
        }
      }
      const declared = declareIndependence(state);
      if (declared.ok) {
        state = declared.state;
        declaredYear = state.year;
      }
    }
    state = runAiTurn(state).state;
    state = endTurn(state);
  }
  const me = human(state);
  const id = me?.id ?? "p1";
  const mine = state.colonies.filter((c) => c.owner === id);
  return {
    campaign,
    seed,
    turns: state.turn,
    outcome: state.outcome ?? "running",
    colonies: mine.length,
    people: state.units.filter((u) => u.owner === id && u.work !== null).length,
    fathers: me?.fathers.length ?? 0,
    rebels: nationRebelPercent(state, id),
    declaredYear,
    rebel50,
    royal,
    soldiers: state.units.filter((u) => u.owner === id && u.kind === "soldier").length,
    regularsLeft: state.units.filter((u) => u.owner === "crown" && u.kind === "soldier").length,
    rivalsColonies: state.colonies.filter((c) => c.owner !== id).length,
    score: score(state, id)
  };
};

const games = Number(process.argv[2] ?? "4");
const only = process.argv[3];
const declareAt = Number(process.argv[4] ?? "50");
const guards = Number(process.argv[5] ?? "1");
const campaigns = CAMPAIGNS.filter((c) => only === undefined || only === "all" || c === only);
for (const campaign of campaigns) {
  const results: Result[] = [];
  for (let seed = 1; seed <= games; seed++) results.push(play(campaign, seed * 7919, declareAt));
  console.log(`\n== ${campaign} (${CAMPAIGN_INFO[campaign].startYear}–${CAMPAIGN_INFO[campaign].endYear}) ==`);
  if (process.env["SIM_TABLE"] === "1") console.table(results);
  const reached = results.filter((r) => r.rebel50 !== null);
  const years = reached.map((r) => r.rebel50 ?? 0).sort((a, b) => a - b);
  const declared = results.filter((r) => r.declaredYear !== null);
  const won = declared.filter((r) => r.outcome === "won").length;
  const lost = declared.filter((r) => r.outcome === "lost").length;
  console.log(
    JSON.stringify({
      partidas: results.length,
      turnos: results[0]?.turns,
      chegaram50: reached.length,
      anoMediano50: years[Math.floor(years.length / 2)] ?? null,
      personagensMedio: Math.round(results.reduce((sum, r) => sum + r.fathers, 0) / results.length),
      coloniasRivaisMax: Math.max(...results.map((r) => r.rivalsColonies)),
      guerras: declared.length,
      vitorias: won,
      derrotas: lost,
      semDesfecho: declared.length - won - lost
    })
  );
}
