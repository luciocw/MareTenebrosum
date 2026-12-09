import { describe, expect, it } from "vitest";
import { endTurn } from "./turn.ts";
import { CAMPAIGN_INFO, CAMPAIGNS } from "./campaigns.ts";
import { foundColony } from "./colony.ts";
import { drawCandidates, FATHER_INFO, FATHERS, hasEffect } from "./fathers.ts";
import { createGame, dailyChallenge, HUMAN_PLAYER_ID } from "./game.ts";
import { checkOutcome } from "./independence.ts";
import { NATION_BONUS, TERRAIN_INFO } from "./rules.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { addUnit } from "./units.ts";

const landTiles = (campaign: "americas" | "oceania", seed: number): number =>
  createGame({ seed, nation: "england", campaign }).map.tiles.filter((t) => !TERRAIN_INFO[t].isWater).length;

describe("campanhas", () => {
  it("cada campanha tem pelo menos três personagens para escolher", () => {
    for (const campaign of CAMPAIGNS) {
      expect(FATHERS.filter((f) => FATHER_INFO[f].campaign === campaign).length).toBeGreaterThanOrEqual(3);
    }
  });

  it("Vinland: ano 1000, rivais da época, povos e personagens próprios", () => {
    const game = createGame({ seed: 9, nation: "norse", campaign: "vinland" });
    expect(game.campaign).toBe("vinland");
    expect(game.year).toBe(1000);
    expect(game.players).toHaveLength(3);
    expect(game.players.slice(1).every((p) => CAMPAIGN_INFO.vinland.rivalPool.includes(p.nation) && p.nation !== "norse")).toBe(true);
    expect(game.settlements.length).toBeGreaterThan(0);
    expect(game.settlements.every((s) => ["beothuk", "mikmaq", "innu"].includes(s.tribe))).toBe(true);
    const player = game.players[0];
    if (player === undefined) throw new Error("sem jogador");
    expect(drawCandidates(game, player).every((f) => FATHER_INFO[f].campaign === "vinland")).toBe(true);
    expect(checkOutcome({ ...game, year: CAMPAIGN_INFO.vinland.endYear }, HUMAN_PLAYER_ID)).toBe("timeUp");
    expect(checkOutcome({ ...game, year: 1800 - 1 }, HUMAN_PLAYER_ID)).toBe("timeUp");
  });

  it("Oceania: arquipélago com menos terra, rivais da época e nomes de colônia próprios", () => {
    const game = createGame({ seed: 4, nation: "england", campaign: "oceania" });
    expect(game.year).toBe(1770);
    expect(game.players.slice(1).every((p) => CAMPAIGN_INFO.oceania.rivalPool.includes(p.nation))).toBe(true);
    expect(game.settlements.every((s) => ["maori", "aboriginal", "tahitian"].includes(s.tribe))).toBe(true);
    const seeds = [1, 2, 3, 4, 5];
    const islands = seeds.reduce((sum, seed) => sum + landTiles("oceania", seed), 0);
    const continent = seeds.reduce((sum, seed) => sum + landTiles("americas", seed), 0);
    expect(islands).toBeLessThan(continent);

    const land = game.map.tiles.findIndex((t, i) => !TERRAIN_INFO[t].isWater && game.settlements.every((s) => Math.abs(s.position.x - (i % 40)) + Math.abs(s.position.y - Math.floor(i / 40)) > 3));
    const colonist = addUnit(game, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: land % 40, y: Math.floor(land / 40) } });
    const founded = foundColony(colonist.state, colonist.unitId);
    if (!founded.ok) throw new Error(founded.error);
    expect(founded.state.colonies[0]?.name).toBe("Sydney Cove");
  });

  it("personagens de campanhas diferentes com o mesmo efeito dão o mesmo bônus", () => {
    const game = createGame({ seed: 1, nation: "norse", campaign: "vinland" });
    const player = game.players[0];
    if (player === undefined) throw new Error("sem jogador");
    expect(hasEffect({ ...player, fathers: ["leif"] }, "sight")).toBe(true);
    expect(hasEffect({ ...player, fathers: ["deSoto"] }, "sight")).toBe(true);
    expect(hasEffect({ ...player, fathers: ["leif"] }, "bells")).toBe(false);
  });

  it("um save v6 (antes das campanhas) abre como partida nas Américas", () => {
    const game = createGame({ seed: 2, nation: "portugal" });
    const legacy = JSON.stringify({ ...game, version: 6 }, (key, value: unknown) => (key === "campaign" ? undefined : value));
    const loaded = deserializeGame(legacy);
    expect(loaded.ok && loaded.state.campaign).toBe("americas");
    expect(deserializeGame(serializeGame(game))).toEqual({ ok: true, state: game });
  });

  it("cada campanha tem nações jogáveis com bônus e nomes de colônia", () => {
    for (const campaign of CAMPAIGNS) {
      for (const nation of CAMPAIGN_INFO[campaign].nations) {
        const game = createGame({ seed: 3, nation, campaign });
        expect(game.players[0]?.nation).toBe(nation);
        expect(NATION_BONUS[nation]).toBeDefined();
      }
    }
  });
});

describe("calendário", () => {
  it("a Oceania tem duas estações por ano; as outras campanhas, um turno por ano", () => {
    const oceania = createGame({ seed: 3, nation: "england", campaign: "oceania" });
    const once = endTurn(oceania);
    const twice = endTurn(once);
    expect(once.year).toBe(oceania.year);
    expect(twice.year).toBe(oceania.year + 1);
    const americas = createGame({ seed: 3, nation: "portugal", campaign: "americas" });
    expect(endTurn(americas).year).toBe(americas.year + 1);
  });
});

describe("expedição e desafio do dia", () => {
  it("o desafio do dia é o mesmo para o mesmo dia e muda de um dia para outro", () => {
    expect(dailyChallenge("2026-12-09")).toEqual(dailyChallenge("2026-12-09"));
    const days = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((d) => dailyChallenge(d).seed);
    expect(new Set(days).size).toBe(4);
    const challenge = dailyChallenge("2026-12-09");
    expect(CAMPAIGN_INFO[challenge.campaign].nations).toContain(challenge.nation);
  });

  it("a expedição termina depois dos turnos combinados", () => {
    let game = createGame({ seed: 5, nation: "portugal", mode: { kind: "expedition", turns: 3, daily: null } });
    // Joga os turnos 1, 2 e 3; ao encerrar o terceiro, a expedição acaba.
    for (let i = 0; i < 2; i++) game = endTurn(game);
    expect(game.outcome).toBeNull();
    game = endTurn(game);
    expect(game.outcome).toBe("timeUp");
  });
});
