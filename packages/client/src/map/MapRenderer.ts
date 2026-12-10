import {
  samePosition,
  attitudeLevel,
  isExplored,
  type AttitudeLevel,
  findPath,
  findPlayer,
  findUnit,
  isWaterAt,
  visibleTiles,
  type GameState,
  type NationId,
  type Position,
  type Unit
} from "@mare/engine";
import { Application, Container, Graphics, Sprite, Text } from "pixi.js";
import { PALETTE, toPixiColor } from "./palette.ts";
import { colonyTexture, hash, parchmentTexture, settlementTexture, terrainTexture, TERRAIN_VARIANTS, TILE, unitTexture } from "./textures.ts";

/** Vermelho-lacre: caminho proposto e destino a confirmar. */
const WAX = 0x8e2a1f;

export interface RenderInput {
  readonly game: GameState;
  readonly selectedUnitId: string | null;
  /** Destino marcado esperando confirmação (caminho em vermelho-lacre). */
  readonly preview: Position | null;
}

export interface MapRendererOptions {
  readonly onTileTap: (position: Position) => void;
  /** Arrastou a unidade selecionada até um tile. */
  readonly onUnitDrag: (position: Position) => void;
  /** Toque longo (ou clique direito) num tile. */
  readonly onTileHold: (position: Position) => void;
}

/** Quanto tempo o dedo fica parado para contar como toque longo. */
const HOLD_MS = 450;

/** Escalas inteiras deixam os pixels nítidos. */
const ZOOM_LEVELS = [2, 3, 4, 5, 6] as const;
const DEFAULT_ZOOM_INDEX = 1;
/** Em tela estreita (celular), a partida abre um nível mais afastada: cabe mais mapa em volta do navio. */
const NARROW_SCREEN = 640;
const DRAG_THRESHOLD = 8;
const PINCH_STEP = 1.35;

/** Pedra das ruínas dos rumores. */
const RUIN_STONE = 0xe4dcc4;
const INK = toPixiColor(PALETTE.ink);
const PARCHMENT = toPixiColor(PALETTE.parchment);

const ATTITUDE_COLORS: Readonly<Record<AttitudeLevel, number>> = {
  friendly: toPixiColor("#5f8a3a"),
  wary: toPixiColor("#d0a032"),
  tense: toPixiColor("#c46a2a"),
  hostile: toPixiColor("#9b2d20")
};

const EDGES: readonly { readonly dx: number; readonly dy: number }[] = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 }
];

interface PointerInfo {
  readonly startX: number;
  readonly startY: number;
  x: number;
  y: number;
}

/**
 * Desenha o mapa como uma carta náutica: pergaminho em branco onde ainda não
 * se explorou, costa traçada a tinta e rumos cruzando o oceano.
 * Não contém regras: só lê o estado do jogo e avisa quando um tile é tocado.
 */
const NEIGHBOR_OFFSETS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1]
];

export class MapRenderer {
  private readonly world = new Container();
  private readonly terrainLayer = new Container();
  private readonly improvements = new Graphics();
  private readonly fogLayer = new Container();
  private readonly decor = new Graphics();
  private readonly ink = new Graphics();
  private readonly pathLayer = new Graphics();
  private readonly colonyLayer = new Container();
  private readonly unitLayer = new Container();
  private readonly selection = new Graphics();

  private fogSprites: Sprite[] = [];
  private mapKey = "";
  private tilesRef: readonly string[] | null = null;
  private zoomIndex = DEFAULT_ZOOM_INDEX;
  private input: RenderInput | null = null;
  private elapsed = 0;

  private readonly pointers = new Map<number, PointerInfo>();
  private dragging = false;
  private pinchDistance = 0;

  private constructor(
    private readonly app: Application,
    private readonly options: MapRendererOptions
  ) {
    this.world.addChild(
      this.terrainLayer,
      this.improvements,
      this.fogLayer,
      this.decor,
      this.ink,
      this.pathLayer,
      this.colonyLayer,
      this.unitLayer,
      this.selection
    );
    if (app.screen.width < NARROW_SCREEN) this.zoomIndex = DEFAULT_ZOOM_INDEX - 1;
    this.world.scale.set(this.zoom);
    app.stage.addChild(this.world);

    const canvas = app.canvas;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onContextMenu);
    canvas.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });

    app.ticker.add((ticker) => {
      this.elapsed += ticker.deltaMS;
      this.selection.alpha = 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed / 400));
      this.clampCamera();
    });
  }

  static async create(host: HTMLElement, options: MapRendererOptions): Promise<MapRenderer> {
    const app = new Application();
    await app.init({
      resizeTo: host,
      background: PALETTE.parchment,
      antialias: false,
      resolution: window.devicePixelRatio,
      autoDensity: true
    });
    host.appendChild(app.canvas);
    return new MapRenderer(app, options);
  }

  destroy(): void {
    const canvas = this.app.canvas;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("contextmenu", this.onContextMenu);
    canvas.removeEventListener("pointercancel", this.onPointerCancel);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("wheel", this.onWheel);
    // As texturas ficam em cache entre montagens; só os objetos são destruídos.
    this.app.destroy(true, { children: true });
  }

  private get zoom(): number {
    return ZOOM_LEVELS[this.zoomIndex] ?? ZOOM_LEVELS[DEFAULT_ZOOM_INDEX];
  }

  update(input: RenderInput): void {
    this.input = input;
    const { game } = input;
    const key = `${game.seed}:${game.map.width}x${game.map.height}`;
    // Derrubar mata muda o terreno: o mapa é redesenhado quando os tiles mudam.
    if (key !== this.mapKey || game.map.tiles !== this.tilesRef) {
      this.mapKey = key;
      this.tilesRef = game.map.tiles;
      this.buildMap(game);
    }
    this.drawImprovements(game);
    this.drawFogAndInk(game);
    this.drawColonies(game);
    this.drawUnits(game);
    this.drawSelection(input);
  }

  /** Centraliza a câmera num tile, no pedaço do mapa que a barra e o painel não cobrem. */
  centerOn(position: Position): void {
    const center = this.visibleCenter();
    this.world.x = center.x - (position.x * TILE + TILE / 2) * this.zoom;
    this.world.y = center.y - (position.y * TILE + TILE / 2) * this.zoom;
    this.clampCamera();
  }

  /** Centro da área livre do mapa. */
  private visibleCenter(): { x: number; y: number } {
    const area = this.freeArea();
    return { x: area.right / 2, y: (area.top + area.bottom) / 2 };
  }

  /** Área do mapa que a barra do topo e o painel não cobrem (painel embaixo no celular em pé, à direita deitado). */
  private freeArea(): { top: number; right: number; bottom: number } {
    const screen = this.app.screen;
    const whole = { top: 0, right: screen.width, bottom: screen.height };
    if (typeof document === "undefined") return whole;
    const canvas = this.app.canvas.getBoundingClientRect();
    let top = 0;
    let right = screen.width;
    let bottom = screen.height;
    const bar = document.querySelector(".topbar")?.getBoundingClientRect();
    if (bar !== undefined) top = Math.max(0, bar.bottom - canvas.top);
    const panel = document.querySelector(".ledger")?.getBoundingClientRect();
    if (panel !== undefined) {
      if (panel.width > canvas.width * 0.6) bottom = Math.min(bottom, panel.top - canvas.top);
      else right = Math.min(right, panel.left - canvas.left);
    }
    if (right < 120 || bottom - top < 120) return whole;
    return { top, right, bottom };
  }

  zoomBy(step: number): void {
    const screen = this.app.screen;
    this.setZoom(this.zoomIndex + step, screen.width / 2, screen.height / 2);
  }

  private buildMap(game: GameState): void {
    const { map } = game;
    this.terrainLayer.removeChildren().forEach((child) => child.destroy());
    this.fogLayer.removeChildren().forEach((child) => child.destroy());

    this.fogSprites = map.tiles.map((terrain, index) => {
      const x = index % map.width;
      const y = Math.floor(index / map.width);
      const variant = Math.floor(hash(x, y, game.seed) * TERRAIN_VARIANTS);

      const tile = new Sprite(terrainTexture(terrain, variant));
      tile.position.set(x * TILE, y * TILE);
      this.terrainLayer.addChild(tile);

      const fog = new Sprite(parchmentTexture(variant));
      fog.position.set(x * TILE, y * TILE);
      this.fogLayer.addChild(fog);
      return fog;
    });

    this.drawDecor(game);
  }

  /** Estradas (trilhas de terra batida) e campos arados (sulcos). */
  private drawImprovements(game: GameState): void {
    const g = this.improvements;
    g.clear();
    const width = game.map.width;
    const roadTiles = new Set<number>(game.roads);
    for (const colony of game.colonies) roadTiles.add(colony.position.y * width + colony.position.x);

    for (const index of game.plowed) {
      const x = (index % width) * TILE;
      const y = Math.floor(index / width) * TILE;
      for (let row = 3; row < TILE; row += 4) g.rect(x + 2, y + row, TILE - 4, 1);
    }
    if (game.plowed.length > 0) g.fill({ color: 0x6e5d4b, alpha: 0.45 });

    // Estrada: borda escura e miolo de terra clara, para se destacar em qualquer terreno.
    const tracePaths = (): void => {
      for (const index of game.roads) {
        const cx = (index % width) * TILE + TILE / 2;
        const cy = Math.floor(index / width) * TILE + TILE / 2;
        let linked = false;
        for (const [dx, dy] of NEIGHBOR_OFFSETS) {
          const nx = (index % width) + dx;
          const ny = Math.floor(index / width) + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= game.map.height || !roadTiles.has(ny * width + nx)) continue;
          linked = true;
          g.moveTo(cx, cy).lineTo(cx + (dx * TILE) / 2, cy + (dy * TILE) / 2);
        }
        if (!linked) g.circle(cx, cy, 1.5);
      }
    };
    if (game.roads.length === 0) return;
    tracePaths();
    g.stroke({ color: 0x4a3622, width: 3, cap: "round", join: "round" });
    tracePaths();
    g.stroke({ color: 0xd2b27a, width: 1.5, cap: "round", join: "round" });
  }

  /** Rosa dos ventos e linhas de rumo, como nas cartas portulanas. */
  private drawDecor(game: GameState): void {
    const g = this.decor;
    g.clear();
    const cx = (game.map.width - 2) * TILE;
    const cy = 7 * TILE;
    const reach = Math.max(game.map.width, game.map.height) * TILE * 1.5;

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      g.moveTo(cx, cy).lineTo(cx + Math.cos(angle) * reach, cy + Math.sin(angle) * reach);
    }
    g.stroke({ width: 0.5, color: INK, alpha: 0.13 });

    const point = (angle: number, length: number, width: number, color: number): void => {
      const tip = { x: cx + Math.cos(angle) * length, y: cy + Math.sin(angle) * length };
      const left = { x: cx + Math.cos(angle - Math.PI / 2) * width, y: cy + Math.sin(angle - Math.PI / 2) * width };
      const right = { x: cx + Math.cos(angle + Math.PI / 2) * width, y: cy + Math.sin(angle + Math.PI / 2) * width };
      g.poly([left.x, left.y, tip.x, tip.y, right.x, right.y]).fill({ color }).stroke({ width: 0.5, color: INK });
    };

    g.circle(cx, cy, 14).stroke({ width: 0.75, color: INK, alpha: 0.8 });
    g.circle(cx, cy, 16).stroke({ width: 0.5, color: INK, alpha: 0.5 });
    for (let i = 0; i < 4; i++) point(Math.PI / 4 + (i * Math.PI) / 2, 13, 2.5, PARCHMENT);
    for (let i = 0; i < 4; i++) point(-Math.PI / 2 + (i * Math.PI) / 2, 24, 3.5, i === 0 ? toPixiColor("#9b2d20") : INK);
    g.circle(cx, cy, 2).fill({ color: PARCHMENT }).stroke({ width: 0.5, color: INK });
  }

  private drawFogAndInk(game: GameState): void {
    const { map } = game;
    const player = findPlayer(game, game.currentPlayerId);
    if (player === null) return;
    const explored = player.explored;
    const visible = visibleTiles(game, player.id);
    const isKnown = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
      return explored[y * map.width + x] === 1;
    };

    this.fogSprites.forEach((sprite, index) => {
      sprite.visible = explored[index] !== 1;
    });

    const g = this.ink;
    g.clear();

    // Esmaece o que já foi explorado mas está fora da vista agora.
    let dimmed = false;
    explored.forEach((value, index) => {
      if (value !== 1 || visible.has(index)) return;
      g.rect((index % map.width) * TILE, Math.floor(index / map.width) * TILE, TILE, TILE);
      dimmed = true;
    });
    if (dimmed) g.fill({ color: PARCHMENT, alpha: 0.32 });

    const edgeRect = (x: number, y: number, dx: number, dy: number, inset: number): void => {
      const px = x * TILE;
      const py = y * TILE;
      if (dy === -1) g.rect(px, py + inset, TILE, 1);
      if (dy === 1) g.rect(px, py + TILE - 1 - inset, TILE, 1);
      if (dx === -1) g.rect(px + inset, py, 1, TILE);
      if (dx === 1) g.rect(px + TILE - 1 - inset, py, 1, TILE);
    };

    const forEachExploredEdge = (test: (x: number, y: number, nx: number, ny: number) => boolean, inset: number): boolean => {
      let any = false;
      explored.forEach((value, index) => {
        if (value !== 1) return;
        const x = index % map.width;
        const y = Math.floor(index / map.width);
        for (const { dx, dy } of EDGES) {
          if (!test(x, y, x + dx, y + dy)) continue;
          edgeRect(x, y, dx, dy, inset);
          any = true;
        }
      });
      return any;
    };

    const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < map.width && y < map.height;
    const coast = (x: number, y: number, nx: number, ny: number): boolean =>
      inMap(nx, ny) && !isWaterAt(map, { x, y }) && isWaterAt(map, { x: nx, y: ny });

    // Linha de costa a tinta, com um segundo traço fino na água, como nas cartas antigas.
    if (forEachExploredEdge(coast, 0)) g.fill({ color: INK });
    const coastFromWater = (x: number, y: number, nx: number, ny: number): boolean =>
      inMap(nx, ny) && isWaterAt(map, { x, y }) && !isWaterAt(map, { x: nx, y: ny });
    if (forEachExploredEdge(coastFromWater, 2)) g.fill({ color: INK, alpha: 0.3 });

    // Borda entre o conhecido e o desconhecido: o mapa "sendo desenhado".
    if (forEachExploredEdge((_x, _y, nx, ny) => !isKnown(nx, ny), 0)) g.fill({ color: INK, alpha: 0.45 });
  }

  private drawColonies(game: GameState): void {
    this.colonyLayer.removeChildren().forEach((child) => child.destroy());

    // Rumores já avistados: duas colunas quebradas, desenho original.
    const ruins = new Graphics();
    for (const rumor of game.rumors) {
      if (!isExplored(game, game.currentPlayerId, rumor)) continue;
      const x = rumor.x * TILE;
      const y = rumor.y * TILE;
      ruins.rect(x + 3, y + 12, 10, 2).fill({ color: INK });
      ruins.rect(x + 4, y + 5, 3, 7).fill({ color: RUIN_STONE });
      ruins.rect(x + 3, y + 4, 5, 2).fill({ color: RUIN_STONE });
      ruins.rect(x + 9, y + 8, 3, 4).fill({ color: RUIN_STONE });
      ruins.rect(x + 12, y + 11, 2, 1).fill({ color: RUIN_STONE });
      ruins.rect(x + 5, y + 6, 1, 5).fill({ color: INK, alpha: 0.35 });
    }
    this.colonyLayer.addChild(ruins);

    // Aldeias nativas já descobertas, com um sinal da atitude ao lado.
    const pips = new Graphics();
    for (const settlement of game.settlements) {
      if (!isExplored(game, game.currentPlayerId, settlement.position)) continue;
      const sprite = new Sprite(settlementTexture(settlement.tribe));
      sprite.position.set(settlement.position.x * TILE, settlement.position.y * TILE);
      this.colonyLayer.addChild(sprite);
      const x = settlement.position.x * TILE + TILE - 4;
      const y = settlement.position.y * TILE + 1;
      pips.rect(x - 1, y - 1, 5, 5).fill({ color: INK });
      pips.rect(x, y, 3, 3).fill({ color: ATTITUDE_COLORS[attitudeLevel(settlement.attitude)] });
    }
    this.colonyLayer.addChild(pips);

    for (const colony of game.colonies) {
      if (colony.owner !== game.currentPlayerId && !isExplored(game, game.currentPlayerId, colony.position)) continue;
      const nation = findPlayer(game, colony.owner)?.nation ?? "portugal";
      const sprite = new Sprite(colonyTexture(nation));
      sprite.position.set(colony.position.x * TILE, colony.position.y * TILE);
      this.colonyLayer.addChild(sprite);

      // Nome escrito a tinta sob a vila, como numa carta.
      const label = new Text({
        text: colony.name,
        style: { fontFamily: "IM Fell English, Georgia, serif", fontSize: 7, fill: INK, fontStyle: "italic" },
        resolution: 8
      });
      label.anchor.set(0.5, 0);
      label.position.set(colony.position.x * TILE + TILE / 2, colony.position.y * TILE + TILE - 2);
      this.colonyLayer.addChild(label);
    }
  }

  private drawUnits(game: GameState): void {
    this.unitLayer.removeChildren().forEach((child) => child.destroy());
    const nationOf = (owner: string): NationId => findPlayer(game, owner)?.nation ?? "portugal";
    const stacks = new Map<string, Unit[]>();
    const seen = visibleTiles(game, game.currentPlayerId);
    for (const unit of game.units) {
      if (unit.carriedBy !== null || unit.work !== null || unit.europe !== null) continue;
      // Unidades estrangeiras só aparecem onde as nossas enxergam.
      if (unit.owner !== game.currentPlayerId && !seen.has(unit.position.y * game.map.width + unit.position.x)) continue;
      const key = `${unit.position.x},${unit.position.y}`;
      stacks.set(key, [...(stacks.get(key) ?? []), unit]);
    }

    for (const stack of stacks.values()) {
      // A unidade selecionada fica por cima da pilha.
      const unit = stack.find((u) => u.id === this.input?.selectedUnitId) ?? stack[0];
      if (unit === undefined) continue;
      const stackSize = stack.length;

      const sprite = new Sprite(unitTexture(unit.kind, nationOf(unit.owner), game.campaign));
      sprite.position.set(unit.position.x * TILE, unit.position.y * TILE);
      this.unitLayer.addChild(sprite);

      const pips = new Graphics();
      const cargo = game.units.filter((u) => u.carriedBy === unit.id).length;
      for (let i = 0; i < cargo; i++) pips.rect(unit.position.x * TILE + 2 + i * 3, unit.position.y * TILE + TILE - 2, 2, 2);
      for (let i = 1; i < stackSize; i++) pips.rect(unit.position.x * TILE + TILE - 3, unit.position.y * TILE + 1 + (i - 1) * 3, 2, 2);
      if (cargo > 0 || stackSize > 1) pips.fill({ color: INK });
      if (unit.movesLeft === 0 && unit.owner === game.currentPlayerId && !unit.fortified) sprite.alpha = 0.7;
      // Fortificada: um pequeno escudo no canto superior esquerdo.
      if (unit.fortified) {
        const x = unit.position.x * TILE + 1;
        const y = unit.position.y * TILE + 1;
        pips.rect(x, y, 5, 4).rect(x + 1, y + 4, 3, 1).rect(x + 2, y + 5, 1, 1).fill({ color: INK });
        pips.rect(x + 1, y + 1, 3, 2).fill({ color: 0xe9dcbc });
      }
      // Especialista: uma pequena medalha dourada no canto superior esquerdo.
      if (unit.kind === "colonist" && unit.skill !== null && !unit.fortified) {
        const x = unit.position.x * TILE + 1;
        const y = unit.position.y * TILE + 1;
        pips.rect(x, y, 5, 5).fill({ color: INK });
        pips.rect(x + 1, y + 1, 3, 3).fill({ color: 0xd9a530 });
      }
      this.unitLayer.addChild(pips);
    }
  }

  private drawSelection({ game, selectedUnitId, preview }: RenderInput): void {
    this.selection.clear();
    this.pathLayer.clear();
    if (selectedUnitId === null) return;
    const unit = findUnit(game, selectedUnitId);
    if (unit === null) return;

    const x = unit.position.x * TILE;
    const y = unit.position.y * TILE;
    const corner = 4;
    const s = this.selection;
    // Cantoneiras de tinta em volta da unidade selecionada.
    s.rect(x - 1, y - 1, corner, 1).rect(x - 1, y - 1, 1, corner);
    s.rect(x + TILE + 1 - corner, y - 1, corner, 1).rect(x + TILE, y - 1, 1, corner);
    s.rect(x - 1, y + TILE, corner, 1).rect(x - 1, y + TILE + 1 - corner, 1, corner);
    s.rect(x + TILE + 1 - corner, y + TILE, corner, 1).rect(x + TILE, y + TILE + 1 - corner, 1, corner);
    s.fill({ color: INK });

    // Caminho proposto (arrastando a unidade ou esperando o segundo toque).
    const proposed = this.dragTarget ?? preview;
    if (proposed !== null && !samePosition(proposed, unit.position)) {
      const route = findPath(game, unit.id, proposed) ?? [];
      route.forEach((step) => {
        this.pathLayer.rect(step.x * TILE + TILE / 2 - 1.5, step.y * TILE + TILE / 2 - 1.5, 3, 3);
      });
      if (route.length > 0) this.pathLayer.fill({ color: WAX });
      this.pathLayer.rect(proposed.x * TILE + 1, proposed.y * TILE + 1, TILE - 2, TILE - 2).stroke({ color: WAX, width: 1.5 });
      return;
    }

    if (unit.destination === null) return;
    const path = findPath(game, unit.id, unit.destination) ?? [];
    path.forEach((step) => {
      this.pathLayer.rect(step.x * TILE + TILE / 2 - 1, step.y * TILE + TILE / 2 - 1, 2, 2);
    });
    if (path.length > 0) this.pathLayer.fill({ color: INK, alpha: 0.8 });
  }

  private setZoom(index: number, anchorX: number, anchorY: number): void {
    const next = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, index));
    if (next === this.zoomIndex) return;
    const before = this.zoom;
    this.zoomIndex = next;
    const after = this.zoom;
    // Mantém o ponto sob o dedo/cursor no mesmo lugar.
    this.world.x = anchorX - ((anchorX - this.world.x) / before) * after;
    this.world.y = anchorY - ((anchorY - this.world.y) / before) * after;
    this.world.scale.set(after);
    this.clampCamera();
  }

  private clampCamera(): void {
    const input = this.input;
    if (input === null) return;
    const mapWidth = input.game.map.width * TILE * this.zoom;
    const mapHeight = input.game.map.height * TILE * this.zoom;
    const margin = TILE * this.zoom * 2;

    // O mapa pode ir até a borda da área livre, para nada ficar escondido atrás da barra ou do painel.
    const area = this.freeArea();
    const clampAxis = (value: number, mapSize: number, start: number, end: number): number => {
      if (mapSize + margin * 2 <= end - start) return start + (end - start - mapSize) / 2;
      return Math.min(start + margin, Math.max(end - mapSize - margin, value));
    };
    this.world.x = clampAxis(this.world.x, mapWidth, 0, area.right);
    this.world.y = clampAxis(this.world.y, mapHeight, area.top, area.bottom);
  }

  private screenToTile(screenX: number, screenY: number): Position {
    const rect = this.app.canvas.getBoundingClientRect();
    const localX = (screenX - rect.left - this.world.x) / this.zoom;
    const localY = (screenY - rect.top - this.world.y) / this.zoom;
    return { x: Math.floor(localX / TILE), y: Math.floor(localY / TILE) };
  }

  /** O dedo começou sobre a unidade selecionada: arrastar move a unidade, não o mapa. */
  private draggingUnit = false;
  private dragTarget: Position | null = null;

  private selectedUnitAt(tile: Position): boolean {
    const input = this.input;
    if (input === null || input.selectedUnitId === null) return false;
    const unit = findUnit(input.game, input.selectedUnitId);
    return unit !== null && unit.carriedBy === null && samePosition(unit.position, tile);
  }

  private holdTimer: number | null = null;
  private held = false;

  private cancelHold(): void {
    if (this.holdTimer !== null) window.clearTimeout(this.holdTimer);
    this.holdTimer = null;
  }

  private tileInMap(tile: Position): boolean {
    const map = this.input?.game.map;
    return map !== undefined && tile.x >= 0 && tile.y >= 0 && tile.x < map.width && tile.y < map.height;
  }

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    const tile = this.screenToTile(event.clientX, event.clientY);
    if (this.tileInMap(tile)) this.options.onTileHold(tile);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.app.canvas.setPointerCapture(event.pointerId);
    this.cancelHold();
    this.held = false;
    // Toque longo só com o dedo (no mouse, o clique direito faz o mesmo).
    if (event.pointerType !== "mouse") {
      const x = event.clientX;
      const y = event.clientY;
      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = null;
        if (this.pointers.size !== 1 || this.dragging) return;
        const tile = this.screenToTile(x, y);
        if (!this.tileInMap(tile)) return;
        this.held = true;
        this.draggingUnit = false;
        this.options.onTileHold(tile);
      }, HOLD_MS);
    }
    this.pointers.set(event.pointerId, { startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY });
    if (this.pointers.size === 1) {
      this.dragging = false;
      this.draggingUnit = this.selectedUnitAt(this.screenToTile(event.clientX, event.clientY));
      this.dragTarget = null;
    } else {
      this.draggingUnit = false;
      this.dragTarget = null;
    }
    if (this.pointers.size === 2) {
      this.dragging = true;
      this.pinchDistance = this.currentPinchDistance();
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId);
    if (pointer === undefined) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    if (this.pointers.size >= 2) {
      const distance = this.currentPinchDistance();
      if (this.pinchDistance <= 0) return;
      const ratio = distance / this.pinchDistance;
      const rect = this.app.canvas.getBoundingClientRect();
      const center = this.pinchCenter();
      if (ratio > PINCH_STEP || ratio < 1 / PINCH_STEP) {
        this.setZoom(this.zoomIndex + (ratio > 1 ? 1 : -1), center.x - rect.left, center.y - rect.top);
        this.pinchDistance = distance;
      }
      return;
    }

    const moved = Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY);
    if (moved > DRAG_THRESHOLD) {
      this.dragging = true;
      this.cancelHold();
    }
    if (!this.dragging) return;
    if (this.draggingUnit && this.input !== null) {
      const tile = this.screenToTile(event.clientX, event.clientY);
      if (this.dragTarget === null || !samePosition(this.dragTarget, tile)) {
        this.dragTarget = tile;
        this.drawSelection(this.input);
      }
      return;
    }
    this.world.x += dx;
    this.world.y += dy;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.cancelHold();
    if (this.held) {
      this.held = false;
      this.pointers.delete(event.pointerId);
      return;
    }
    const wasTap = this.pointers.size === 1 && !this.dragging;
    const dropped = this.pointers.size === 1 && this.dragging && this.draggingUnit ? this.dragTarget : null;
    this.pointers.delete(event.pointerId);
    this.draggingUnit = false;
    this.dragTarget = null;
    if (dropped !== null) {
      if (this.input !== null) this.drawSelection(this.input);
      this.options.onUnitDrag(dropped);
      return;
    }
    if (!wasTap || this.input === null) return;
    const tile = this.screenToTile(event.clientX, event.clientY);
    const { map } = this.input.game;
    if (tile.x < 0 || tile.y < 0 || tile.x >= map.width || tile.y >= map.height) return;
    this.options.onTileTap(tile);
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const rect = this.app.canvas.getBoundingClientRect();
    this.setZoom(this.zoomIndex + (event.deltaY < 0 ? 1 : -1), event.clientX - rect.left, event.clientY - rect.top);
  };

  private currentPinchDistance(): number {
    const [a, b] = [...this.pointers.values()];
    if (a === undefined || b === undefined) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private pinchCenter(): { x: number; y: number } {
    const [a, b] = [...this.pointers.values()];
    if (a === undefined || b === undefined) return { x: 0, y: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
}
