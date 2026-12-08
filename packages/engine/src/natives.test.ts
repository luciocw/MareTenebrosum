import { describe, expect, it } from "vitest";
import { foundColony, foundColonyBlocker, replaceColony, type ColonyResult } from "./colony.ts";
import { amountOf } from "./economy.ts";
import { updatePlayer } from "./europe.ts";
import { createGame } from "./game.ts";
import { chebyshevDistance } from "./map.ts";
import { moveAlongPath, moveUnit, type MoveResult } from "./movement.ts";
import {
  attackSettlement,
  ATTITUDE_HOSTILE,
  attitudeLevel,
  buyFromSettlement,
  giveGift,
  GIFT_ATTITUDE,
  GIFT_GOLD,
  learnSkill,
  runNatives,
  sellToSettlement,
  speakToChief,
  TRIBE_INFO,
  type NativeResult
} from "./natives.ts";
import { colonyProduction } from "./production.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState, Settlement } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

// Aldeia tupi em (2,1); costa em x = 4.
const ROWS = ["....-~", "....-~", "....-~", "....-~"];

const village = (overrides: Partial<Settlement> = {}): Settlement => ({
  id: "n1",
  tribe: "tupi",
  position: { x: 2, y: 1 },
  attitude: 70,
  taught: false,
  visited: false,
  saturation: 0,
  stock: 100,
  ...overrides
});

const withVillage = (overrides: Partial<Settlement> = {}): GameState => ({ ...stateFromRows(ROWS), settlements: [village(overrides)] });

const ok = (result: NativeResult | MoveResult | ColonyResult): GameState => {
  if (!result.ok) throw new Error(`esperava sucesso: ${result.error}`);
  return result.state;
};

const gold = (state: GameState): number => state.players[0]?.gold ?? 0;

describe("aldeias no mapa", () => {
  it("são geradas longe umas das outras e da chegada", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const game = createGame({ seed, nation: "portugal" });
      expect(game.settlements.length).toBeGreaterThanOrEqual(4);
      for (const a of game.settlements) {
        for (const b of game.settlements) {
          if (a.id !== b.id) expect(chebyshevDistance(a.position, b.position)).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });

  it("bloqueiam a passagem e impedem colônia colada", () => {
    const walker = addUnit(withVillage(), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(moveUnit(walker.state, walker.unitId, { x: 2, y: 1 })).toEqual({ ok: false, error: "impassable" });
    expect(foundColonyBlocker(walker.state, walker.unitId)).toBe("too-close");
  });

  it("ir até a aldeia para no tile vizinho", () => {
    const walker = addUnit(withVillage(), { kind: "scout", owner: "p1", position: { x: 0, y: 3 } });
    const moved = ok(moveAlongPath(walker.state, walker.unitId, { x: 2, y: 1 }));
    const unit = findUnit(moved, walker.unitId);
    expect(chebyshevDistance(unit?.position ?? { x: 0, y: 0 }, { x: 2, y: 1 })).toBe(1);
    expect(unit?.destination).toBeNull();
  });
});

describe("interações", () => {
  it("batedor fala com o chefe uma vez só", () => {
    const scout = addUnit(withVillage(), { kind: "scout", owner: "p1", position: { x: 1, y: 1 } });
    const result = speakToChief(scout.state, scout.unitId, "n1");
    if (!result.ok) throw new Error(result.error);
    expect(["gift", "tales", "welcome"]).toContain(result.outcome.kind);
    expect(result.state.settlements[0]?.visited).toBe(true);
    const again = addUnit(result.state, { kind: "scout", owner: "p1", position: { x: 3, y: 1 } });
    expect(speakToChief(again.state, again.unitId, "n1")).toEqual({ ok: false, error: "already-visited" });
  });

  it("colono aprende o ofício e produz o dobro", () => {
    const pupil = addUnit(withVillage(), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const learned = ok(learnSkill(pupil.state, pupil.unitId, "n1"));
    expect(findUnit(learned, pupil.unitId)?.skill).toBe(TRIBE_INFO.tupi.skill);
    const other = addUnit(learned, { kind: "colonist", owner: "p1", position: { x: 3, y: 1 } });
    expect(learnSkill(other.state, other.unitId, "n1")).toEqual({ ok: false, error: "already-taught" });
  });

  it("aldeia desconfiada não ensina", () => {
    const pupil = addUnit(withVillage({ attitude: 30 }), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(learnSkill(pupil.state, pupil.unitId, "n1")).toEqual({ ok: false, error: "refused" });
  });

  it("especialista produz o dobro no tile", () => {
    const rows = ["~~~~~~", "~%%%~~", "~%.%~~", "~%%%~~", "~~~~~~"];
    const founder = addUnit(stateFromRows(rows), { kind: "colonist", owner: "p1", position: { x: 2, y: 2 } });
    const founded = ok(foundColony(founder.state, founder.unitId));
    const colony = founded.colonies[0];
    if (colony === undefined) throw new Error();
    const expert = { ...founded, units: founded.units.map((u) => ({ ...u, skill: "sugar" as const, work: { colonyId: colony.id, job: { kind: "tile" as const, position: { x: 1, y: 1 }, good: "sugar" as const } } })) };
    expect(colonyProduction(expert, colony).harvested.sugar).toBe(3 * 2);
  });

  it("presente custa ouro e melhora a atitude", () => {
    const visitor = addUnit(withVillage({ attitude: 50 }), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const gifted = ok(giveGift(visitor.state, visitor.unitId, "n1"));
    expect(gifted.settlements[0]?.attitude).toBe(50 + GIFT_ATTITUDE);
    expect(gold(gifted)).toBe(gold(visitor.state) - GIFT_GOLD);
  });

  it("navio vende o que a aldeia quer pelo dobro, e compra o que ela produz", () => {
    const ship = addUnit(withVillage(), { kind: "caravel", owner: "p1", position: { x: 4, y: 1 } });
    // Aldeia em (3,1) para ficar ao lado do mar.
    const coastal: GameState = { ...ship.state, settlements: [village({ position: { x: 3, y: 1 } })] };
    const loaded = { ...coastal, units: coastal.units.map((u) => ({ ...u, goods: { tools: 100, ore: 100 } })) };
    const soldTools = ok(sellToSettlement(loaded, ship.unitId, "n1", "tools"));
    const soldOre = ok(sellToSettlement(soldTools, ship.unitId, "n1", "ore"));
    const toolsGold = gold(soldTools) - gold(loaded);
    expect(toolsGold).toBeGreaterThan(0);
    expect(gold(soldOre)).toBeGreaterThan(gold(soldTools));
    expect(soldTools.settlements[0]?.saturation).toBeGreaterThan(0);

    const bought = ok(buyFromSettlement(soldOre, ship.unitId, "n1"));
    expect(amountOf(findUnit(bought, ship.unitId)?.goods ?? {}, "sugar")).toBe(100);
    expect(bought.settlements[0]?.stock).toBe(0);
  });

  it("atacar: a vitória destrói a aldeia; o povo inteiro se irrita", () => {
    const base: GameState = {
      ...stateFromRows(ROWS),
      settlements: [village(), village({ id: "n2", position: { x: 0, y: 3 }, attitude: 60 })]
    };
    // Tenta com várias seeds até ver uma vitória e uma derrota.
    const outcomes = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      const soldier = addUnit({ ...base, seed }, { kind: "soldier", owner: "p1", position: { x: 1, y: 1 } });
      const result = attackSettlement(soldier.state, soldier.unitId, "n1");
      if (!result.ok) throw new Error(result.error);
      outcomes.add(result.outcome.kind);
      if (result.outcome.kind === "victory") {
        expect(result.state.settlements.map((s) => s.id)).toEqual(["n2"]);
        expect(result.state.settlements[0]?.attitude).toBe(20);
      } else {
        expect(findUnit(result.state, soldier.unitId)?.kind).toBe("colonist");
      }
    }
    expect(outcomes).toEqual(new Set(["victory", "defeat"]));
  });
});

describe("turno dos nativos", () => {
  it("colônia perto da aldeia irrita; longe, a atitude volta ao temperamento", () => {
    const founder = addUnit(withVillage({ attitude: 70 }), { kind: "colonist", owner: "p1", position: { x: 0, y: 3 } });
    const founded = ok(foundColony(founder.state, founder.unitId));
    const after = runNatives(founded, ["p1"]).state;
    expect(after.settlements[0]?.attitude).toBe(68);
    const calm = runNatives(withVillage({ attitude: 60 }), ["p1"]).state;
    expect(calm.settlements[0]?.attitude).toBe(61);
  });

  it("aldeia hostil ataca colônia indefesa e leva bens; paliçada repele", () => {
    let raided = false;
    let repelled = false;
    for (let turn = 1; turn < 40 && !(raided && repelled); turn++) {
      const founder = addUnit({ ...withVillage({ attitude: 5 }), turn }, { kind: "colonist", owner: "p1", position: { x: 0, y: 3 } });
      const founded = ok(foundColony(founder.state, founder.unitId));
      const colonyId = founded.colonies[0]?.id ?? "";
      const stocked = replaceColony(founded, colonyId, (c) => ({ ...c, storage: { furs: 80 } }));
      const open = runNatives(stocked, ["p1"]);
      const hit = open.events.find((e) => e.kind === "colonyRaided");
      if (hit !== undefined && hit.kind === "colonyRaided") {
        raided = true;
        expect(hit.amount).toBe(40);
      }
      const walled = replaceColony(stocked, colonyId, (c) => ({ ...c, buildings: { ...c.buildings, stockade: 1 } }));
      if (runNatives(walled, ["p1"]).events.some((e) => e.kind === "raidRepelled")) repelled = true;
    }
    expect(raided).toBe(true);
    expect(repelled).toBe(true);
  });

  it("faixas de atitude", () => {
    expect(attitudeLevel(80)).toBe("friendly");
    expect(attitudeLevel(50)).toBe("wary");
    expect(attitudeLevel(25)).toBe("tense");
    expect(attitudeLevel(ATTITUDE_HOSTILE - 1)).toBe("hostile");
  });

  it("sem ouro não há presente", () => {
    const poor = updatePlayer(withVillage(), "p1", (p) => ({ ...p, gold: 0 }));
    const visitor = addUnit(poor, { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(giveGift(visitor.state, visitor.unitId, "n1")).toEqual({ ok: false, error: "not-enough-gold" });
  });
});
