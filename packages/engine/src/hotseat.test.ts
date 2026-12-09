import { describe, expect, it } from "vitest";
import { createGame, HUMAN_PLAYER_ID, SECOND_PLAYER_ID } from "./game.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { endTurn, humanPlayers } from "./turn.ts";

describe("dois jogadores no mesmo aparelho", () => {
  it("cada um joga a sua vez; o mundo anda depois do segundo", () => {
    const game = createGame({ seed: 21, nation: "portugal", secondNation: "england" });
    expect(humanPlayers(game)).toEqual([HUMAN_PLAYER_ID, SECOND_PLAYER_ID]);
    expect(game.players.filter((p) => p.ai)).toHaveLength(1);
    expect(game.units.filter((u) => u.owner === SECOND_PLAYER_ID)).toHaveLength(3);

    const second = endTurn(game);
    expect(second.currentPlayerId).toBe(SECOND_PLAYER_ID);
    expect(second.turn).toBe(game.turn);
    const round = endTurn(second);
    expect(round.currentPlayerId).toBe(HUMAN_PLAYER_ID);
    expect(round.turn).toBe(game.turn + 1);
  });

  it("uma partida longa a dois roda sem erro e o save funciona", () => {
    let game = createGame({ seed: 8, nation: "france", secondNation: "spain", campaign: "americas" });
    for (let i = 0; i < 80; i++) game = endTurn(game);
    expect(game.turn).toBe(41);
    // Um retrato a cada 5 turnos, para os dois jogadores.
    for (const player of game.players.filter((p) => !p.ai)) expect(player.history.length).toBe(8);
    const loaded = deserializeGame(serializeGame(game));
    expect(loaded.ok).toBe(true);
  });
});
