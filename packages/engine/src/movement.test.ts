import { describe, expect, it } from "vitest";
import { isExplored } from "./fog.ts";
import { findPath, moveAlongPath, moveUnit, pathTurns } from "./movement.ts";
import { MOVE_STEP } from "./rules.ts";
import { stateFromRows } from "./testing.ts";
import type { GameState } from "./types.ts";
import { addUnit, findUnit } from "./units.ts";

// Coluna 0-1 terra, coluna 2 águas rasas, depois oceano.
const ROWS = [
  "..T-~~",
  ".nA-~~",
  "...-~~",
  "..%-~~"
];

const expectOk = (result: ReturnType<typeof moveUnit>): GameState => {
  if (!result.ok) throw new Error(`esperava sucesso, veio ${result.error}`);
  return result.state;
};

describe("moveUnit — terra", () => {
  it("anda um passo em terreno aberto gastando o movimento", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const next = expectOk(moveUnit(state, unitId, { x: 1, y: 0 }));
    expect(findUnit(next, unitId)).toMatchObject({ position: { x: 1, y: 0 }, movesLeft: 0 });
  });

  it("recusa passo sem movimento sobrando", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const moved = expectOk(moveUnit(state, unitId, { x: 1, y: 0 }));
    expect(moveUnit(moved, unitId, { x: 0, y: 0 })).toEqual({ ok: false, error: "no-moves-left" });
  });

  it("recusa tiles não vizinhos e fora do mapa", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    expect(moveUnit(state, unitId, { x: 2, y: 2 })).toEqual({ ok: false, error: "not-adjacent" });
    expect(moveUnit(state, unitId, { x: -1, y: 0 })).toEqual({ ok: false, error: "out-of-bounds" });
  });

  it("terreno difícil custa mais pontos", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "scout", owner: "p1", position: { x: 0, y: 1 } });
    const next = expectOk(moveUnit(state, unitId, { x: 1, y: 1 }));
    expect(findUnit(next, unitId)?.movesLeft).toBe(MOVE_STEP * 4 - MOVE_STEP * 2);
  });

  it("não entra na água sem navio", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 2, y: 0 } });
    expect(moveUnit(state, unitId, { x: 3, y: 0 })).toEqual({ ok: false, error: "no-transport" });
  });

  it("não move unidade de outro jogador", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p2", position: { x: 0, y: 0 } });
    expect(moveUnit(state, unitId, { x: 1, y: 0 })).toEqual({ ok: false, error: "not-your-unit" });
  });
});

describe("moveUnit — navios e transporte", () => {
  const withShip = () => {
    const ship = addUnit(stateFromRows(ROWS), { kind: "caravel", owner: "p1", position: { x: 4, y: 1 } });
    const cargo = addUnit(ship.state, { kind: "colonist", owner: "p1", position: { x: 4, y: 1 }, carriedBy: ship.unitId });
    return { state: cargo.state, shipId: ship.unitId, cargoId: cargo.unitId };
  };

  it("navio só anda na água e leva a carga junto", () => {
    const { state, shipId, cargoId } = withShip();
    const next = expectOk(moveUnit(state, shipId, { x: 3, y: 1 }));
    expect(findUnit(next, shipId)?.position).toEqual({ x: 3, y: 1 });
    expect(findUnit(next, cargoId)?.position).toEqual({ x: 3, y: 1 });
    expect(moveUnit(next, shipId, { x: 2, y: 1 })).toEqual({ ok: false, error: "impassable" });
  });

  it("desembarcar leva a unidade à terra e gasta o turno", () => {
    const { state, shipId, cargoId } = withShip();
    const atCoast = expectOk(moveUnit(state, shipId, { x: 3, y: 1 }));
    const landed = expectOk(moveUnit(atCoast, cargoId, { x: 2, y: 2 }));
    expect(findUnit(landed, cargoId)).toMatchObject({ position: { x: 2, y: 2 }, carriedBy: null, movesLeft: 0 });
  });

  it("unidade em terra embarca num navio vizinho com espaço", () => {
    const ship = addUnit(stateFromRows(ROWS), { kind: "caravel", owner: "p1", position: { x: 3, y: 2 } });
    const walker = addUnit(ship.state, { kind: "soldier", owner: "p1", position: { x: 2, y: 2 } });
    const boarded = expectOk(moveUnit(walker.state, walker.unitId, { x: 3, y: 2 }));
    expect(findUnit(boarded, walker.unitId)).toMatchObject({ carriedBy: ship.unitId, movesLeft: 0 });
  });

  it("navio cheio não aceita mais ninguém", () => {
    const ship = addUnit(stateFromRows(ROWS), { kind: "caravel", owner: "p1", position: { x: 3, y: 2 } });
    const a = addUnit(ship.state, { kind: "colonist", owner: "p1", position: { x: 3, y: 2 }, carriedBy: ship.unitId });
    const b = addUnit(a.state, { kind: "colonist", owner: "p1", position: { x: 3, y: 2 }, carriedBy: ship.unitId });
    const walker = addUnit(b.state, { kind: "soldier", owner: "p1", position: { x: 2, y: 2 } });
    expect(moveUnit(walker.state, walker.unitId, { x: 3, y: 2 })).toEqual({ ok: false, error: "no-transport" });
  });
});

describe("findPath e moveAlongPath", () => {
  it("contorna a montanha quando é mais barato", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "scout", owner: "p1", position: { x: 1, y: 2 } });
    const path = findPath(state, unitId, { x: 2, y: 0 });
    expect(path).not.toBeNull();
    expect(path?.some((p) => p.x === 2 && p.y === 1)).toBe(false);
  });

  it("não acha caminho para unidade de terra atravessar o mar", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    expect(findPath(state, unitId, { x: 5, y: 0 })).toBeNull();
  });

  it("não planeja rota por tiles desconhecidos", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS, false), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    expect(findPath(state, unitId, { x: 2, y: 3 })).toBeNull();
  });

  it("anda o que der e guarda o destino para o próximo turno", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    const result = moveAlongPath(state, unitId, { x: 2, y: 3 });
    if (!result.ok) throw new Error(result.error);
    const unit = findUnit(result.state, unitId);
    expect(unit?.position).not.toEqual({ x: 0, y: 0 });
    expect(unit?.destination).toEqual({ x: 2, y: 3 });
  });

  it("limpa o destino ao chegar", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS), { kind: "scout", owner: "p1", position: { x: 0, y: 0 } });
    const result = moveAlongPath(state, unitId, { x: 0, y: 2 });
    if (!result.ok) throw new Error(result.error);
    expect(findUnit(result.state, unitId)).toMatchObject({ position: { x: 0, y: 2 }, destination: null });
  });
});

describe("névoa de guerra", () => {
  it("andar revela os tiles em volta", () => {
    const { state, unitId } = addUnit(stateFromRows(ROWS, false), { kind: "colonist", owner: "p1", position: { x: 0, y: 0 } });
    expect(isExplored(state, "p1", { x: 2, y: 2 })).toBe(false);
    const next = expectOk(moveUnit(state, unitId, { x: 1, y: 1 }));
    expect(isExplored(next, "p1", { x: 2, y: 2 })).toBe(true);
  });
});

describe("estimativa de turnos", () => {
  it("conta o movimento de hoje e os turnos seguintes", () => {
    const state = stateFromRows(["~~~~~~~~~~", "~........~", "~~~~~~~~~~"]);
    const colonist = addUnit(state, { kind: "colonist", owner: "p1", position: { x: 1, y: 1 } });
    expect(pathTurns(colonist.state, colonist.unitId, { x: 2, y: 1 })).toBe(1);
    expect(pathTurns(colonist.state, colonist.unitId, { x: 4, y: 1 })).toBe(3);
    expect(pathTurns(colonist.state, colonist.unitId, { x: 0, y: 0 })).toBe(null);
  });
});
