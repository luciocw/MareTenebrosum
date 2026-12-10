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
  type NativeResult,
  foundMission,
  buyLand,
  giveGoods,
  hireGuide,
  demandTribute,
  MISSION_ATTITUDE,
  LAND_PRICE,
  formAlliance,
  giftAlly,
  hasAllyNear,
  ALLIANCE_GOLD,
  ALLY_GIFT_TURNS,
  ALLY_GRACE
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
  mission: null,
  landGranted: [],
  lastTribute: -100,
  ally: null,
  allyDue: 0,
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
    const founder = addUnit(withVillage({ attitude: 60 }), { kind: "colonist", owner: "p1", position: { x: 0, y: 3 } });
    const founded = ok(foundColony(founder.state, founder.unitId));
    const after = runNatives(founded, ["p1"]).state;
    // +1 de volta ao temperamento, -2 pela colônia encostada.
    expect(after.settlements[0]?.attitude).toBe(59);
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

describe("relações com as aldeias", () => {
  it("missão: só o missionário funda", () => {
    const colonist = addUnit(withVillage({ attitude: 50 }), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(foundMission(colonist.state, colonist.unitId, "n1")).toEqual({ ok: false, error: "not-a-missionary" });
  });

  it("missão: o missionário fica na aldeia, a amizade sobe e vêm convertidos", () => {
    const missionary = addUnit(withVillage({ attitude: 50 }), { kind: "missionary", owner: "p1", position: { x: 1, y: 1 } });
    const founded = ok(foundMission(missionary.state, missionary.unitId, "n1"));
    expect(founded.settlements[0]?.mission).toBe("p1");
    expect(founded.settlements[0]?.attitude).toBe(50 + MISSION_ATTITUDE);
    expect(findUnit(founded, missionary.unitId)).toBe(null);
    let current = founded;
    let converts = 0;
    for (let turn = 0; turn < 80 && converts === 0; turn++) {
      const result = runNatives({ ...current, turn: current.turn + turn }, ["p1"]);
      current = result.state;
      converts += result.events.filter((e) => e.kind === "convertJoined").length;
    }
    expect(converts).toBeGreaterThan(0);
    expect(current.units.some((u) => u.origin === "convert")).toBe(true);
  });

  it("terras compradas: colônia vizinha não irrita a aldeia", () => {
    const buyer = addUnit(withVillage(), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const bought = ok(buyLand(buyer.state, buyer.unitId, "n1"));
    const settlement = bought.settlements[0];
    if (settlement === undefined) throw new Error("sem aldeia");
    expect(settlement.landGranted).toContain("p1");
    expect(gold(bought)).toBe(gold(buyer.state) - LAND_PRICE);
    expect(buyLand(bought, buyer.unitId, "n1")).toEqual({ ok: false, error: "already-granted" });
  });

  it("bens que a aldeia quer valem mais que outros", () => {
    const ship = addUnit(withVillage({ position: { x: 3, y: 1 }, attitude: 40 }), { kind: "caravel", owner: "p1", position: { x: 4, y: 1 } });
    const loaded: GameState = { ...ship.state, units: ship.state.units.map((u) => ({ ...u, goods: { tools: 100, ore: 100 } })) };
    const wanted = TRIBE_INFO.tupi.wants[0] ?? "tools";
    const other = wanted === "ore" ? "tools" : "ore";
    const gaveWanted = ok(giveGoods({ ...loaded, units: loaded.units.map((u) => ({ ...u, goods: { [wanted]: 100 } })) }, ship.unitId, "n1", wanted));
    const gaveOther = ok(giveGoods({ ...loaded, units: loaded.units.map((u) => ({ ...u, goods: { [other]: 100 } })) }, ship.unitId, "n1", other));
    expect(gaveWanted.settlements[0]?.attitude ?? 0).toBeGreaterThan(gaveOther.settlements[0]?.attitude ?? 0);
  });

  it("guia só em aldeia amiga; tributo irrita e não se repete logo", () => {
    const visitor = addUnit(withVillage({ attitude: 50 }), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(hireGuide(visitor.state, visitor.unitId, "n1")).toEqual({ ok: false, error: "not-friendly-enough" });
    const friendly = addUnit(withVillage({ attitude: 90 }), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const hired = ok(hireGuide(friendly.state, friendly.unitId, "n1"));
    expect(hired.units.some((u) => u.kind === "scout")).toBe(true);

    const soldier = addUnit(withVillage({ attitude: 70 }), { kind: "soldier", owner: "p1", position: { x: 1, y: 1 } });
    const demanded = ok(demandTribute(soldier.state, soldier.unitId, "n1"));
    expect(demanded.settlements[0]?.attitude).toBe(45);
    const again = { ...demanded, units: demanded.units.map((u) => ({ ...u, movesLeft: 3 })) };
    expect(demandTribute(again, soldier.unitId, "n1")).toEqual({ ok: false, error: "too-soon" });
  });
});

describe("alianças com aldeias", () => {
  const allied = (): { state: GameState; scoutId: string } => {
    const scout = addUnit(withVillage({ attitude: 80 }), { kind: "scout", owner: "p1", position: { x: 1, y: 1 } });
    return { state: ok(formAlliance(scout.state, scout.unitId, "n1")), scoutId: scout.unitId };
  };

  it("só aldeia amiga aceita, e o presente sela a aliança", () => {
    const scout = addUnit(withVillage({ attitude: 50 }), { kind: "scout", owner: "p1", position: { x: 1, y: 1 } });
    expect(formAlliance(scout.state, scout.unitId, "n1")).toEqual({ ok: false, error: "not-friendly-enough" });
    const { state } = allied();
    expect(state.settlements[0]?.ally).toBe("p1");
    expect(state.players[0]?.gold).toBe((withVillage().players[0]?.gold ?? 0) - ALLIANCE_GOLD);
  });

  it("guerreiros aliados ajudam a defender colônias próximas", () => {
    const { state } = allied();
    const settler = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 0, y: 3 } });
    const founded = ok(foundColony(settler.state, settler.unitId));
    const colony = founded.colonies[0];
    if (colony === undefined) throw new Error("sem colônia");
    expect(hasAllyNear(founded, colony)).toBe(true);
  });

  it("pede presente de tempos em tempos; sem presente, a aliança acaba", () => {
    const { state } = allied();
    const due = { ...state, turn: state.turn + ALLY_GIFT_TURNS };
    const asked = runNatives(due, ["p1"]);
    expect(asked.events.some((e) => e.kind === "allyGiftDue")).toBe(true);
    const paid = ok(giftAlly(asked.state, "p1", "n1"));
    expect(paid.settlements[0]?.allyDue).toBe(due.turn + ALLY_GIFT_TURNS);
    const forgotten = runNatives({ ...asked.state, turn: due.turn + ALLY_GRACE + 1 }, ["p1"]);
    expect(forgotten.events.some((e) => e.kind === "allianceEnded")).toBe(true);
    expect(forgotten.state.settlements[0]?.ally).toBeNull();
  });
});
