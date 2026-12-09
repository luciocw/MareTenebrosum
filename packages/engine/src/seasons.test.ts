import { describe, expect, it } from "vitest";
import { HUMAN_PLAYER_ID } from "./game.ts";
import { MOVE_STEP, UNIT_INFO } from "./rules.ts";
import { isFrozen, isStormy, seasonOf, weatherOf } from "./seasons.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit, maxMoves } from "./units.ts";

const ROWS = ["~~~~~~~~", "~.......", "~.......", "~.......", "~.......", "~.......", "~.......", "~~~~~~~~"];

const at = (turn: number, campaign: GameState["campaign"]): GameState => ({ ...stateFromRows(ROWS), turn, campaign });

describe("estações e clima", () => {
  it("as estações giram a cada turno", () => {
    expect([1, 2, 3, 4, 5].map(seasonOf)).toEqual(["spring", "summer", "autumn", "winter", "spring"]);
  });

  it("o inverno congela Vinland inteira, mas só o norte das Américas", () => {
    expect(isFrozen(at(4, "vinland"), { x: 3, y: 6 })).toBe(true);
    expect(isFrozen(at(4, "americas"), { x: 3, y: 1 })).toBe(true);
    expect(isFrozen(at(4, "americas"), { x: 3, y: 6 })).toBe(false);
    expect(isFrozen(at(3, "vinland"), { x: 3, y: 6 })).toBe(false);
    expect(isFrozen(at(4, "oceania"), { x: 3, y: 1 })).toBe(false);
  });

  it("tempestades só no verão da Oceania", () => {
    expect(isStormy(at(2, "oceania"))).toBe(true);
    expect(isStormy(at(2, "americas"))).toBe(false);
    expect(weatherOf(at(2, "oceania"))).toBe("storms");
    expect(weatherOf(at(4, "vinland"))).toBe("harshWinter");
    expect(weatherOf(at(1, "vinland"))).toBeNull();
  });

  it("o clima atrasa batedores no inverno e navios na tempestade, sem parar ninguém", () => {
    const winter = addUnit(at(4, "vinland"), { kind: "scout", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 3 } });
    const scout = winter.state.units.find((u) => u.id === winter.unitId);
    if (scout === undefined) throw new Error("sem batedor");
    expect(maxMoves(winter.state, scout)).toBe(UNIT_INFO.scout.moves - MOVE_STEP);
    const colonist = addUnit(winter.state, { kind: "colonist", owner: HUMAN_PLAYER_ID, position: { x: 3, y: 3 } });
    const walker = colonist.state.units.find((u) => u.id === colonist.unitId);
    if (walker === undefined) throw new Error("sem colono");
    expect(maxMoves(colonist.state, walker)).toBe(MOVE_STEP);

    const storm = addUnit(at(2, "oceania"), { kind: "caravel", owner: HUMAN_PLAYER_ID, position: { x: 0, y: 0 } });
    const ship = storm.state.units.find((u) => u.id === storm.unitId);
    if (ship === undefined) throw new Error("sem navio");
    expect(maxMoves(storm.state, ship)).toBe(maxMoves({ ...storm.state, turn: 1 }, ship) - MOVE_STEP);
  });
});
