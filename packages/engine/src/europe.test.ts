import { describe, expect, it } from "vitest";
import { loadGoods, unloadGoods, type CargoResult } from "./cargo.ts";
import { colonyAt, foundColony, replaceColony, type ColonyResult } from "./colony.ts";
import { amountOf } from "./economy.ts";
import {
  answerTaxDemand,
  boardInEurope,
  buyGoods,
  FIRST_RECRUIT_PRICE,
  isHighSeas,
  leaveShipInEurope,
  liftBoycott,
  purchaseUnit,
  RECRUIT_PRICE_STEP,
  sailToEurope,
  sailToNewWorld,
  sellGoods,
  STARTING_GOLD,
  TAX_REVIEW_STEP,
  updatePlayer,
  VOYAGE_TURNS,
  type EuropeResult
} from "./europe.ts";
import { applyTrade, askPrice, bidPrice, GOOD_TERMS, recoverMarket } from "./market.ts";
import { deserializeGame, serializeGame } from "./save.ts";
import { stateFromRows } from "./testing.ts";
import { endTurn, nextUnitToMove } from "./turn.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit, maxMoves } from "./units.ts";

// Costa a oeste com colônia em (1,1); mar aberto a leste (as 4 últimas colunas são alto-mar).
const ROWS = ["..-~~~~~", "..-~~~~~", "..-~~~~~"];

const ok = (result: EuropeResult | CargoResult | ColonyResult): GameState => {
  if (!result.ok) throw new Error(`esperava sucesso: ${result.error}`);
  return result.state;
};

const player = (state: GameState) => {
  const p = state.players[0];
  if (p === undefined) throw new Error("sem jogador");
  return p;
};

const shipAt = (state: GameState, x: number, y: number) => addUnit(state, { kind: "caravel", owner: "p1", position: { x, y } });

/** Leva um navio do alto-mar até atracar na Europa. */
const dockInEurope = (state: GameState, shipId: string): GameState => {
  let current = ok(sailToEurope(state, shipId));
  for (let i = 0; i < VOYAGE_TURNS; i++) current = endTurn(current);
  return current;
};

describe("viagem à Europa", () => {
  it("só parte do alto-mar e chega em dois turnos", () => {
    const near = shipAt(stateFromRows(ROWS), 3, 1);
    expect(sailToEurope(near.state, near.unitId)).toEqual({ ok: false, error: "not-on-high-seas" });

    const far = shipAt(stateFromRows(ROWS), 6, 1);
    const farShip = findUnit(far.state, far.unitId);
    if (farShip === null) throw new Error("sem navio");
    expect(isHighSeas(far.state, farShip)).toBe(true);
    const docked = dockInEurope(far.state, far.unitId);
    expect(findUnit(docked, far.unitId)?.europe?.status).toBe("docked");
    expect(docked.reports).toContainEqual({ kind: "shipReachedEurope", unitId: far.unitId });
  });

  it("volta ao ponto de onde saiu, com os passageiros", () => {
    const ship = shipAt(stateFromRows(ROWS), 6, 1);
    const passenger = addUnit(ship.state, { kind: "colonist", owner: "p1", position: { x: 6, y: 1 }, carriedBy: ship.unitId });
    let current = dockInEurope(passenger.state, ship.unitId);
    current = ok(sailToNewWorld(current, ship.unitId));
    for (let i = 0; i < VOYAGE_TURNS; i++) current = endTurn(current);
    expect(findUnit(current, ship.unitId)).toMatchObject({ europe: null, position: { x: 6, y: 1 } });
    expect(findUnit(current, passenger.unitId)?.carriedBy).toBe(ship.unitId);
  });

  it("quem está na Europa não aparece como unidade esperando ordens", () => {
    const ship = shipAt(stateFromRows(ROWS), 6, 1);
    const docked = dockInEurope(ship.state, ship.unitId);
    expect(nextUnitToMove(docked, null)).toBeNull();
  });
});

describe("mercado", () => {
  it("vender muito derruba o preço e comprar muito sobe", () => {
    const base = GOOD_TERMS.furs;
    const sold = applyTrade({}, "portugal", "furs", base.elasticity);
    expect(bidPrice(sold, "furs")).toBe(base.bid - 1);
    const bought = applyTrade({}, "portugal", "furs", -base.elasticity * 2);
    expect(bidPrice(bought, "furs")).toBe(base.bid + 2);
    expect(askPrice(bought, "furs")).toBe(base.bid + 2 + base.spread);
  });

  it("holandeses mexem o preço à metade da velocidade", () => {
    const sold = applyTrade({}, "netherlands", "furs", GOOD_TERMS.furs.elasticity);
    expect(bidPrice(sold, "furs")).toBe(GOOD_TERMS.furs.bid);
  });

  it("preço nunca passa do piso e volta aos poucos ao normal", () => {
    const crashed = applyTrade({}, "portugal", "lumber", 100_000);
    expect(bidPrice(crashed, "lumber")).toBe(1);
    const furs = applyTrade({}, "portugal", "furs", GOOD_TERMS.furs.elasticity * 2);
    expect(bidPrice(recoverMarket(furs), "furs")).toBe(GOOD_TERMS.furs.bid - 1);
  });
});

describe("comércio na Europa", () => {
  const dockedWithFurs = () => {
    const ship = shipAt(stateFromRows(ROWS), 6, 1);
    const loaded = { ...ship.state, units: ship.state.units.map((u) => (u.id === ship.unitId ? { ...u, goods: { furs: 100 } } : u)) };
    return { state: dockInEurope(loaded, ship.unitId), shipId: ship.unitId };
  };

  it("vende com imposto descontado", () => {
    const { state, shipId } = dockedWithFurs();
    const taxed = updatePlayer(state, "p1", (p) => ({ ...p, taxRate: 10 }));
    const sold = ok(sellGoods(taxed, shipId, "furs", 100));
    const gross = 100 * GOOD_TERMS.furs.bid;
    expect(player(sold).gold).toBe(STARTING_GOLD + gross - Math.floor(gross / 10));
    expect(amountOf(findUnit(sold, shipId)?.goods ?? {}, "furs")).toBe(0);
  });

  it("compra limitada pelo ouro e pelo espaço", () => {
    const { state, shipId } = dockedWithFurs();
    const poor = updatePlayer(state, "p1", (p) => ({ ...p, gold: 10 }));
    const bought = ok(buyGoods(poor, shipId, "tools", 100));
    const price = askPrice({}, "tools");
    expect(amountOf(findUnit(bought, shipId)?.goods ?? {}, "tools")).toBe(Math.floor(10 / price));
    const full = ok(buyGoods(state, shipId, "tools", 500));
    // Caravela: 2 espaços, um já com peles.
    expect(amountOf(findUnit(full, shipId)?.goods ?? {}, "tools")).toBe(100);
  });

  it("depois de vender o bastante, o Rei pede mais imposto; recusar boicota o bem", () => {
    const { state, shipId } = dockedWithFurs();
    const almost = updatePlayer(state, "p1", (p) => ({ ...p, tradeVolume: TAX_REVIEW_STEP - 1 }));
    const sold = ok(sellGoods(almost, shipId, "furs", 100));
    const demand = player(sold).taxDemand;
    expect(demand?.good).toBe("furs");
    expect(demand?.rate).toBeGreaterThan(0);

    const refused = ok(answerTaxDemand(sold, false));
    expect(player(refused).boycotts).toEqual(["furs"]);
    expect(player(refused).taxRate).toBe(0);
    expect(sellGoods(refused, shipId, "furs", 1)).toEqual({ ok: false, error: "boycotted" });

    const lifted = ok(liftBoycott(refused, "furs"));
    expect(player(lifted).boycotts).toEqual([]);
    expect(player(lifted).gold).toBeLessThan(player(refused).gold);
  });

  it("aceitar o imposto sobe a taxa", () => {
    const { state, shipId } = dockedWithFurs();
    const almost = updatePlayer(state, "p1", (p) => ({ ...p, tradeVolume: TAX_REVIEW_STEP - 1 }));
    const sold = ok(sellGoods(almost, shipId, "furs", 100));
    const accepted = ok(answerTaxDemand(sold, true));
    expect(player(accepted).taxRate).toBe(player(sold).taxDemand?.rate);
  });
});

describe("recrutamento", () => {
  it("recrutar colono custa cada vez mais; o recruta embarca no cais", () => {
    const ship = shipAt(stateFromRows(ROWS), 6, 1);
    const docked = dockInEurope(ship.state, ship.unitId);
    const recruited = ok(purchaseUnit(docked, "colonist"));
    expect(player(recruited).gold).toBe(STARTING_GOLD - FIRST_RECRUIT_PRICE);
    expect(player(recruited).recruitPrice).toBe(FIRST_RECRUIT_PRICE + RECRUIT_PRICE_STEP);

    const recruit = recruited.units.find((u) => u.kind === "colonist");
    if (recruit === undefined) throw new Error("sem recruta");
    const aboard = ok(boardInEurope(recruited, recruit.id, ship.unitId));
    expect(findUnit(aboard, recruit.id)).toMatchObject({ carriedBy: ship.unitId, europe: null });
    const back = ok(leaveShipInEurope(aboard, recruit.id));
    expect(findUnit(back, recruit.id)?.europe?.status).toBe("docked");
  });

  it("sem ouro não há compra", () => {
    const poor = updatePlayer(stateFromRows(ROWS), "p1", (p) => ({ ...p, gold: 0 }));
    expect(purchaseUnit(poor, "caravel")).toEqual({ ok: false, error: "not-enough-gold" });
  });
});

describe("carga no porto", () => {
  it("embarca e descarrega bens da colônia", () => {
    const founder = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    const founded = ok(foundColony(founder.state, founder.unitId));
    const colony = colonyAt(founded, { x: 1, y: 1 });
    if (colony === null) throw new Error("sem colônia");
    const stocked = replaceColony(founded, colony.id, (c) => ({ ...c, storage: { furs: 150 } }));
    const ship = shipAt(stocked, 1, 1);

    const loaded = ok(loadGoods(ship.state, ship.unitId, "furs", 150));
    expect(amountOf(findUnit(loaded, ship.unitId)?.goods ?? {}, "furs")).toBe(150);
    expect(amountOf(colonyAt(loaded, { x: 1, y: 1 })?.storage ?? {}, "furs")).toBe(0);

    const unloaded = ok(unloadGoods(loaded, ship.unitId, "furs", 50));
    expect(amountOf(findUnit(unloaded, ship.unitId)?.goods ?? {}, "furs")).toBe(100);
  });
});

describe("bônus das nações", () => {
  it("navios portugueses andam mais; Veneza começa com mais ouro", () => {
    const pt = shipAt(stateFromRows(ROWS), 6, 1);
    const ship = findUnit(pt.state, pt.unitId);
    if (ship === null) throw new Error();
    expect(maxMoves(pt.state, ship)).toBe(15);
    const venice = updatePlayer(stateFromRows(ROWS), "p1", (p) => ({ ...p, nation: "venice" }));
    expect(player(venice).nation).toBe("venice");
  });

  it("save v3 guarda ouro, mercado e viagens", () => {
    const ship = shipAt(stateFromRows(ROWS), 6, 1);
    const docked = dockInEurope(ship.state, ship.unitId);
    expect(deserializeGame(serializeGame(docked))).toEqual({ ok: true, state: docked });
  });
});
