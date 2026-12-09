import {
  autoPlace,
  defenderCells,
  placeableDefenders,
  findColony,
  findPlayer,
  type BattleSetup,
  type DefenderPlacement,
  type GameState,
  type PendingBattle,
  type Position
} from "@mare/engine";
import { useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent } from "react";
import { useTranslate, type MessageKey } from "../../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../../i18n/names.ts";
import { TILE, unitCanvas } from "../../map/textures.ts";
import type { UiAction } from "../../state/uiReducer.ts";
import { drawField, ROLE_SPRITE, SIDE_COLORS, type BattleArt } from "./drawBattle.ts";

interface DefensePrepProps {
  readonly game: GameState;
  readonly battle: PendingBattle;
  readonly dispatch: Dispatch<UiAction>;
}

const sameCell = (a: Position, b: Position): boolean => a.x === b.x && a.y === b.y;

/** Quem o jogador posiciona: os defensores que lutam desde o início (a milícia de reserva e os aliados chegam depois). */
const startingDefaults = (setup: BattleSetup): DefenderPlacement[] =>
  autoPlace(setup, "defense").defense.filter((p) => placeableDefenders(setup).some((c) => c.id === p.id && !c.reserve));

/** Converte o toque na tela numa casa do campo (o canvas pode estar com bordas por causa da proporção). */
const cellFromPointer = (event: PointerEvent<HTMLCanvasElement>, setup: BattleSetup): Position | null => {
  const rect = event.currentTarget.getBoundingClientRect();
  const width = setup.field.width * TILE;
  const height = setup.field.height * TILE;
  const scale = Math.min(rect.width / width, rect.height / height);
  const left = rect.left + (rect.width - width * scale) / 2;
  const top = rect.top + (rect.height - height * scale) / 2;
  const x = Math.floor((event.clientX - left) / (TILE * scale));
  const y = Math.floor((event.clientY - top) / (TILE * scale));
  if (x < 0 || y < 0 || x >= setup.field.width || y >= setup.field.height) return null;
  return { x, y };
};

const entryKey = (setup: BattleSetup, x: number): MessageKey => {
  const middle = Math.floor(setup.field.width / 2);
  return x < middle ? "prep.entry.0" : x === middle ? "prep.entry.1" : "prep.entry.2";
};

/** Preparação da defesa: entradas anunciadas, defensores arrastáveis, posição automática e resolução automática. */
export const DefensePrep = ({ game, battle, dispatch }: DefensePrepProps) => {
  const t = useTranslate();
  const { setup } = battle;
  const [placement, setPlacement] = useState<DefenderPlacement[]>(() => startingDefaults(setup));
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<Position | null>(null);
  const [dragging, setDragging] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  const attacker = findPlayer(game, setup.attacker);
  const defender = findPlayer(game, setup.defender);
  const art: BattleArt = useMemo(
    () => ({ attackerNation: attacker?.nation ?? "england", defenderNation: defender?.nation ?? "portugal", campaign: game.campaign }),
    [attacker?.nation, defender?.nation, game.campaign]
  );
  const roleOf = (id: string) => setup.combatants.find((c) => c.id === id)?.role ?? "musket";
  const allowed = useMemo(() => (selected === null ? [] : defenderCells(setup, roleOf(selected))), [selected, setup]);

  /** Muda o defensor de casa; se a casa tem outro defensor, os dois trocam (quando o outro pode ficar lá). */
  const moveTo = (id: string, cell: Position): void => {
    const from = placement.find((p) => p.id === id);
    if (from === undefined || sameCell(from.cell, cell)) return;
    if (!defenderCells(setup, roleOf(id)).some((c) => sameCell(c, cell))) return;
    const other = placement.find((p) => p.id !== id && sameCell(p.cell, cell));
    if (other !== undefined && !defenderCells(setup, roleOf(other.id)).some((c) => sameCell(c, from.cell))) return;
    setPlacement(
      placement.map((p) => (p.id === id ? { ...p, cell } : other !== undefined && p.id === other.id ? { ...p, cell: from.cell } : p))
    );
  };

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context === null || context === undefined) return;
    context.imageSmoothingEnabled = false;
    drawField(context, setup, null, art);
    context.fillStyle = "rgba(241, 234, 214, 0.45)";
    for (const cell of allowed) context.fillRect(cell.x * TILE + 1, cell.y * TILE + 1, TILE - 2, TILE - 2);
    for (const spot of placement) {
      const combatant = setup.combatants.find((c) => c.id === spot.id);
      if (combatant === undefined) continue;
      const cell = dragging && spot.id === selected && hover !== null ? hover : spot.cell;
      context.drawImage(unitCanvas(ROLE_SPRITE[combatant.role], art.defenderNation, art.campaign), cell.x * TILE, cell.y * TILE);
      if (spot.id === selected) {
        context.strokeStyle = SIDE_COLORS.defense;
        context.lineWidth = 1;
        context.strokeRect(cell.x * TILE + 0.5, cell.y * TILE + 0.5, TILE - 1, TILE - 1);
      }
    }
  }, [setup, art, placement, allowed, selected, hover, dragging]);

  const onDown = (event: PointerEvent<HTMLCanvasElement>): void => {
    const cell = cellFromPointer(event, setup);
    if (cell === null) return;
    const here = placement.find((p) => sameCell(p.cell, cell));
    if (here !== undefined) {
      setSelected(here.id);
      setDragging(true);
      setHover(cell);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (selected !== null) moveTo(selected, cell);
  };
  const onMove = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (!dragging) return;
    setHover(cellFromPointer(event, setup));
  };
  const onUp = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (!dragging) return;
    const cell = cellFromPointer(event, setup);
    if (selected !== null && cell !== null) moveTo(selected, cell);
    setDragging(false);
    setHover(null);
  };

  const colony = findColony(game, setup.colonyId)?.name ?? "";
  const nation = t(NATION_NAME_KEYS[art.attackerNation]);
  const entries = setup.field.entries.map((entry, index) => {
    const coming = battle.attack.filter((a) => a.entry === index);
    return { entry, now: coming.filter((a) => a.wave === 0).length, later: coming.filter((a) => a.wave > 0).length };
  });
  const scouted = setup.combatants.some((c) => c.side === "defense" && c.role === "rider");
  const enemyRoles = [...new Set(setup.combatants.filter((c) => c.side === "attack").map((c) => c.role))]
    .map((role) => `${setup.combatants.filter((c) => c.side === "attack" && c.role === role).length}× ${t(`battle.role.${role}`)}`)
    .join(", ");

  return (
    <div className="battle-backdrop" role="dialog" aria-label={t("prep.title", { nation, colony })}>
      <section className="battle">
        <header className="battle__header">
          <h1 className="battle__title">{t("prep.title", { nation, colony })}</h1>
          <p className="battle__hint">{t("prep.body")}</p>
        </header>
        <ul className="battle__entries">
          {entries
            .filter((e) => e.now + e.later > 0)
            .map((e) => (
              <li key={`${e.entry.x}`} style={{ color: SIDE_COLORS.attack }}>
                {t("prep.entryCount", { entry: t(entryKey(setup, e.entry.x)), count: e.now })}
                {e.later > 0 && ` ${t("prep.laterWave", { count: e.later })}`}
              </li>
            ))}
        </ul>
        {scouted && <p className="battle__hint">{t("prep.scouted", { list: enemyRoles })}</p>}
        <div className="battle__field">
          <canvas
            ref={canvas}
            className="battle__canvas battle__canvas--prep"
            width={setup.field.width * TILE}
            height={setup.field.height * TILE}
            aria-label={t("prep.fieldLabel")}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => {
              setDragging(false);
              setHover(null);
            }}
          />
        </div>
        <footer className="battle__controls">
          <button type="button" className="ink-button" onClick={() => setPlacement(startingDefaults(setup))}>
            {t("prep.auto")}
          </button>
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "defendBattle", colonyId: setup.colonyId, defense: null })}>
            {t("prep.resolve")}
          </button>
          <button
            type="button"
            className="ink-button ink-button--primary"
            onClick={() => dispatch({ type: "fightBattle", colonyId: setup.colonyId, defense: placement })}
          >
            {t("prep.fight")}
          </button>
        </footer>
      </section>
    </div>
  );
};
