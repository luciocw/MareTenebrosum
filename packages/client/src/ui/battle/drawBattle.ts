/**
 * Desenha um instante da batalha num canvas 2D, em pixels de arte (16 por casa).
 * Sem sangue: quem cai fica deitado e apagado.
 */
import type { BattleRole, BattleSetup, CampaignId, CellKind, NationId, Terrain, UnitKind } from "@mare/engine";
import { colonyCanvas, hash, terrainCanvas, TERRAIN_VARIANTS, TILE, unitCanvas } from "../../map/textures.ts";
import { PALETTE } from "../../map/palette.ts";
import { drawPixels, paintRows } from "../../art/pixels.ts";
import { frameAt, positionAt, type Tracks } from "./replay.ts";
import type { BattleFrame } from "@mare/engine";

export const ROLE_SPRITE: Readonly<Record<BattleRole, UnitKind>> = {
  musket: "soldier",
  regular: "soldier",
  militia: "colonist",
  rider: "scout",
  artillery: "artillery",
  warrior: "colonist"
};

/** Guerreiro de aldeia aliada: arco, pena e pintura nos ombros. Desenho original. */
const WARRIOR_ROWS: readonly string[] = [
  "................",
  "......F.........",
  "......F.........",
  ".....HHH........",
  ".....SSS.....B..",
  ".....SSS....B.B.",
  "....RSSSR..B...B",
  "...S.SSS.S.B...B",
  "...S.LLL..SB...B",
  ".....LLL...B...B",
  ".....L.L....B.B.",
  ".....L.L.....B..",
  ".....S.S........",
  "....SS.SS.......",
  "................",
  "................"
];

const WARRIOR_PALETTE: Readonly<Record<string, string>> = {
  F: "#b4483a",
  H: "#2b2118",
  S: PALETTE.skin,
  R: "#b4483a",
  L: "#8a6a3f",
  B: PALETTE.woodDark
};

let warriorSprite: HTMLCanvasElement | null = null;

const spriteFor = (role: BattleRole, nation: NationId, campaign: CampaignId): HTMLCanvasElement => {
  if (role !== "warrior") return unitCanvas(ROLE_SPRITE[role], nation, campaign);
  warriorSprite ??= drawPixels(TILE, TILE, (paint) => paintRows(paint, WARRIOR_ROWS, WARRIOR_PALETTE));
  return warriorSprite;
};

const CELL_TERRAIN: Readonly<Record<CellKind, Terrain>> = {
  open: "grassland",
  forest: "forest",
  hill: "hills",
  road: "plains",
  water: "ocean",
  wall: "plains",
  gate: "plains",
  town: "plains"
};

/** Cores dos lados: lacre para o ataque, tinta azul-escura para a defesa. */
export const SIDE_COLORS = { attack: "#b4483a", defense: "#3d5a80" } as const;

export interface BattleArt {
  readonly attackerNation: NationId;
  readonly defenderNation: NationId;
  readonly campaign: CampaignId;
}

export const drawField = (ctx: CanvasRenderingContext2D, setup: BattleSetup, frame: BattleFrame | null, art: BattleArt): void => {
  const { field } = setup;
  for (let y = 0; y < field.height; y++) {
    for (let x = 0; x < field.width; x++) {
      const kind = field.cells[y * field.width + x] ?? "open";
      const variant = Math.floor(hash(x, y, 91) * TERRAIN_VARIANTS);
      ctx.drawImage(terrainCanvas(CELL_TERRAIN[kind], variant), x * TILE, y * TILE);
      if (kind === "road") {
        ctx.fillStyle = PALETTE.plainsDetail;
        ctx.fillRect(x * TILE + 6, y * TILE, 4, TILE);
      }
      if (kind === "town") {
        ctx.fillStyle = "rgba(92, 74, 55, 0.12)";
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
      if (kind === "wall" || kind === "gate") drawStakes(ctx, x, y, kind === "gate" ? frame?.gateHp ?? field.gateHp : -1);
    }
  }
  // A colônia no centro, embaixo.
  ctx.drawImage(colonyCanvas(art.defenderNation), field.center.x * TILE, field.center.y * TILE);
  // Entradas marcadas no alto.
  ctx.fillStyle = "rgba(43, 33, 24, 0.55)";
  for (const entry of field.entries) {
    const cx = entry.x * TILE + TILE / 2;
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - 3 + i, 1 + i, 7 - i * 2, 1);
  }
};

/** Paliçada: estacas de madeira. O portão (gateHp ≥ 0) é uma porta mais escura, ou escombros se caiu. */
const drawStakes = (ctx: CanvasRenderingContext2D, x: number, y: number, gateHp: number): void => {
  const left = x * TILE;
  const top = y * TILE;
  if (gateHp === 0) {
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(left + 2, top + 11, 5, 2);
    ctx.fillRect(left + 9, top + 12, 4, 2);
    return;
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = gateHp > 0 ? PALETTE.woodDark : PALETTE.wood;
    ctx.fillRect(left + i * 4 + 1, top + 3, 3, 12);
    ctx.fillStyle = PALETTE.woodDark;
    ctx.fillRect(left + i * 4 + 2, top + 2, 1, 1);
  }
  if (gateHp > 0) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(left, top + 8, TILE, 1);
  }
};

const SHOT_TRAIL = 3;

export const drawBattle = (
  ctx: CanvasRenderingContext2D,
  setup: BattleSetup,
  frames: readonly BattleFrame[],
  tracks: Tracks,
  tick: number,
  art: BattleArt
): void => {
  const frame = frameAt(frames, tick);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, setup.field.width * TILE, setup.field.height * TILE);
  drawField(ctx, setup, frame, art);
  if (frame === null) return;

  const positions = new Map<string, { x: number; y: number }>();
  // Quem caiu primeiro, para ficar por baixo de quem ainda luta.
  const ordered = [...frame.fighters].sort((a, b) => Number(b.action === "down") - Number(a.action === "down"));
  for (const f of ordered) {
    const combatant = setup.combatants.find((c) => c.id === f.id);
    const at = positionAt(tracks, setup, f.id, tick);
    if (combatant === undefined || at === null) continue;
    const px = Math.round(at.x * TILE);
    const py = Math.round(at.y * TILE);
    positions.set(f.id, { x: px + TILE / 2, y: py + TILE / 2 });
    const nation = combatant.side === "attack" ? art.attackerNation : art.defenderNation;
    const sprite = spriteFor(combatant.role, nation, art.campaign);
    if (f.action === "down") {
      ctx.globalAlpha = 0.35;
      ctx.drawImage(sprite, px, py + 4, TILE, TILE - 4);
      ctx.globalAlpha = 1;
      continue;
    }
    ctx.drawImage(sprite, px, py);
    // Barra de vida: cor do lado, apagando conforme o dano.
    const width = Math.max(1, Math.round((f.hp / combatant.hp) * (TILE - 4)));
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(px + 1, py - 1, TILE - 2, 3);
    ctx.fillStyle = SIDE_COLORS[combatant.side];
    ctx.fillRect(px + 2, py, width, 1);
  }

  // Tiros dos últimos passos: risco claro e fumaça junto a quem atirou.
  const from = Math.max(0, Math.floor(tick) - SHOT_TRAIL);
  for (let t = from; t <= Math.floor(tick); t++) {
    const past = frames[t];
    if (past === undefined) continue;
    const fade = 1 - (tick - t) / (SHOT_TRAIL + 1);
    for (const shot of past.shots) {
      const origin = positions.get(shot.from);
      if (origin === undefined) continue;
      const tx = shot.to.x * TILE + TILE / 2;
      const ty = shot.to.y * TILE + TILE / 2;
      const ranged = Math.abs(origin.x - tx) > TILE * 1.5 || Math.abs(origin.y - ty) > TILE * 1.5;
      ctx.globalAlpha = Math.max(0, fade);
      if (ranged) {
        ctx.strokeStyle = shot.hit ? "#f1ead6" : "rgba(241, 234, 214, 0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(origin.x + 0.5, origin.y + 0.5);
        ctx.lineTo(tx + 0.5, ty + 0.5);
        ctx.stroke();
        ctx.fillStyle = "#d8d2c4";
        ctx.fillRect(origin.x - 2, origin.y - 6, 3, 2);
        ctx.fillRect(origin.x - 1, origin.y - 8, 2, 2);
      } else {
        ctx.fillStyle = "#f1ead6";
        ctx.fillRect(tx - 2, ty - 1, 4, 2);
        ctx.fillRect(tx - 1, ty - 2, 2, 4);
      }
      ctx.globalAlpha = 1;
    }
  }
};
