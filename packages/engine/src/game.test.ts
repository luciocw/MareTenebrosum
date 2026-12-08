import { describe, expect, it } from "vitest";
import { isExplored, visibleTiles } from "./fog.ts";
import { createGame, HUMAN_PLAYER_ID } from "./game.ts";
import { isWaterAt } from "./map.ts";
import { UNIT_INFO } from "./rules.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, nextUnitToMove, skipUnit } from "./turn.ts";
import { addUnit, cargoOf, findUnit } from "./units.ts";

describe("createGame", () => {
  const game = createGame({ seed: 3, nation: "portugal" });

  it("começa em 1492 com uma caravela no mar levando colono e soldado", () => {
    expect(game.year).toBe(1492);
    const ship = game.units.find((u) => u.kind === "caravel");
    expect(ship).toBeDefined();
    if (ship === undefined) return;
    expect(isWaterAt(game.map, ship.position)).toBe(true);
    expect(cargoOf(game, ship.id).map((u) => u.kind).sort()).toEqual(["colonist", "soldier"]);
  });

  it("revela só o entorno do navio", () => {
    const ship = game.units.find((u) => u.kind === "caravel");
    if (ship === undefined) throw new Error("sem navio");
    expect(isExplored(game, HUMAN_PLAYER_ID, ship.position)).toBe(true);
    expect(isExplored(game, HUMAN_PLAYER_ID, { x: 0, y: 0 })).toBe(false);
    // Visão 2 = área 5×5, mas o navio está na penúltima coluna: a borda leste corta uma coluna.
    expect(visibleTiles(game, HUMAN_PLAYER_ID).size).toBe(5 * 4);
  });
});

describe("turnos", () => {
  it("fim de turno avança o ano e devolve o movimento", () => {
    const { state, unitId } = addUnit(stateFromRows(["...", "..."]), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const tired = skipUnit(state, unitId);
    expect(findUnit(tired, unitId)?.movesLeft).toBe(0);
    const next = endTurn(tired);
    expect(next.year).toBe(1493);
    expect(next.turn).toBe(2);
    expect(findUnit(next, unitId)?.movesLeft).toBe(UNIT_INFO.colonist.moves);
  });

  it("unidades com destino continuam andando no turno seguinte", () => {
    const { state, unitId } = addUnit(stateFromRows([".....", "....."]), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const withOrder = { ...state, units: state.units.map((u) => ({ ...u, movesLeft: 0, destination: { x: 4, y: 0 } })) };
    const next = endTurn(withOrder);
    expect(findUnit(next, unitId)?.position).toEqual({ x: 1, y: 0 });
    expect(findUnit(next, unitId)?.destination).toEqual({ x: 4, y: 0 });
  });

  it("próxima unidade pula quem não tem movimento ou está em ordem", () => {
    const a = addUnit(stateFromRows(["..."]), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const b = addUnit(a.state, { kind: "colonist", owner: "p1", position: { x: 1, y: 0 } });
    const c = addUnit(b.state, { kind: "colonist", owner: "p1", position: { x: 2, y: 0 } });
    const state = skipUnit(c.state, b.unitId);
    expect(nextUnitToMove(state, a.unitId)?.id).toBe(c.unitId);
    expect(nextUnitToMove(state, c.unitId)?.id).toBe(a.unitId);
    expect(nextUnitToMove(skipUnit(skipUnit(state, a.unitId), c.unitId), null)).toBeNull();
  });
});

describe("save", () => {
  it("salva e carrega a partida sem perder nada", () => {
    const game = createGame({ seed: 11, nation: "england" });
    const loaded = deserializeGame(serializeGame(game));
    expect(loaded).toEqual({ ok: true, state: game });
  });

  it("recusa saves inválidos", () => {
    expect(deserializeGame("não é json").ok).toBe(false);
    expect(deserializeGame(JSON.stringify({ version: 99 })).ok).toBe(false);
  });
});
