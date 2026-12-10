import { describe, expect, it } from "vitest";
import { chronicle, yearOfTurn } from "./chronicle.ts";
import { foundColony } from "./colony.ts";
import { updatePlayer } from "./europe.ts";
import { stateFromRows } from "./testing.ts";
import { addUnit } from "./units.ts";

const ROWS = ["........", "........", "........", "........"];

describe("crônica da partida", () => {
  it("o ano de um turno segue os turnos por ano da campanha", () => {
    const americas = stateFromRows(ROWS);
    expect(yearOfTurn(americas, 1)).toBe(1492);
    expect(yearOfTurn(americas, 11)).toBe(1502);
    const oceania = { ...americas, campaign: "oceania" as const };
    expect(yearOfTurn(oceania, 1)).toBe(1770);
    expect(yearOfTurn(oceania, 3)).toBe(1771);
  });

  it("sem colônia, a crônica não fala dos povos", () => {
    const base = stateFromRows(ROWS);
    const village = { id: "n1", tribe: "tupi" as const, position: { x: 6, y: 1 }, attitude: 80, taught: false, visited: false, saturation: 0, stock: 100, mission: null, landGranted: [], lastTribute: -100, ally: null, allyDue: 0 };
    expect(chronicle({ ...base, settlements: [village] }, "p1").some((e) => e.kind === "peoples")).toBe(false);
  });

  it("partida recém-começada só tem a chegada e o estado atual", () => {
    expect(chronicle(stateFromRows(ROWS), "p1")).toEqual([
      { kind: "arrival", year: 1492 },
      { kind: "ending", year: 1492, outcome: "ongoing" }
    ]);
  });

  it("conta a primeira colônia, o auge, o conselho, os povos e o desfecho, em ordem", () => {
    const settler = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
    const founded = foundColony(settler.state, settler.unitId);
    if (!founded.ok) throw new Error(founded.error);
    const told = updatePlayer(
      {
        ...founded.state,
        turn: 40,
        year: 1531,
        outcome: "won",
        razed: [
          { tribe: "tupi", by: "p1", year: 1510 },
          { tribe: "tupi", by: "ai1", year: 1512 }
        ]
      },
      "p1",
      (p) => ({
        ...p,
        fathers: ["tiradentes"],
        declaredTurn: 30,
        history: [
          { turn: 1, population: 0, colonies: 0, gold: 1000 },
          { turn: 6, population: 1, colonies: 1, gold: 900 },
          { turn: 21, population: 9, colonies: 3, gold: 400 }
        ]
      })
    );
    expect(chronicle(told, "p1")).toEqual([
      { kind: "arrival", year: 1492 },
      { kind: "firstColony", year: 1497 },
      { kind: "peak", year: 1512, colonies: 3, population: 9 },
      { kind: "council", count: 1 },
      { kind: "peoples", pacts: 0, confederations: 0, razed: 1 },
      { kind: "declared", year: 1521 },
      { kind: "ending", year: 1531, outcome: "won" }
    ]);
  });
});
