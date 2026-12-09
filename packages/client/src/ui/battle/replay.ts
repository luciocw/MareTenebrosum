/**
 * Reprodução da batalha: a simulação do motor dá um quadro por passo;
 * aqui calculamos posições suavizadas entre os quadros para a tela.
 */
import type { BattleFrame, BattleSetup, Position } from "@mare/engine";

interface Move {
  readonly tick: number;
  readonly from: Position;
  readonly to: Position;
}

/** Trajetória de cada combatente: onde entrou e cada passo que deu. */
export type Tracks = ReadonlyMap<string, readonly Move[]>;

export const buildTracks = (frames: readonly BattleFrame[]): Tracks => {
  const tracks = new Map<string, Move[]>();
  const last = new Map<string, Position>();
  for (const frame of frames) {
    for (const f of frame.fighters) {
      if (f.x < 0) continue;
      const here = { x: f.x, y: f.y };
      const before = last.get(f.id);
      if (before !== undefined && before.x === here.x && before.y === here.y) continue;
      const moves = tracks.get(f.id) ?? [];
      // Ao entrar em campo, aparece já no lugar (sem deslizar de fora).
      moves.push({ tick: frame.tick, from: before ?? here, to: here });
      tracks.set(f.id, moves);
      last.set(f.id, here);
    }
  }
  return tracks;
};

/** Posição suavizada no instante `tick` (pode ser fracionário); null se ainda não entrou. */
export const positionAt = (tracks: Tracks, setup: BattleSetup, id: string, tick: number): Position | null => {
  const moves = tracks.get(id);
  if (moves === undefined) return null;
  let current: Move | null = null;
  for (const move of moves) {
    if (move.tick > tick) break;
    current = move;
  }
  if (current === null) return null;
  const step = setup.combatants.find((c) => c.id === id)?.step ?? 1;
  const progress = Math.min(1, Math.max(0, (tick - current.tick) / step));
  return {
    x: current.from.x + (current.to.x - current.from.x) * progress,
    y: current.from.y + (current.to.y - current.from.y) * progress
  };
};

/** Quadro do passo inteiro mais próximo (sem passar do último). */
export const frameAt = (frames: readonly BattleFrame[], tick: number): BattleFrame | null =>
  frames[Math.min(frames.length - 1, Math.max(0, Math.floor(tick)))] ?? null;
