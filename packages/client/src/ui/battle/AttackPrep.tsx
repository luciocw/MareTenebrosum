import {
  autoPlace,
  findColony,
  findPlayer,
  MAX_WAVES,
  TOWN_ROW,
  type AssaultPreview,
  type AttackPlan,
  type BattleSetup,
  type GameState
} from "@mare/engine";
import { useEffect, useMemo, useRef, useState, type Dispatch } from "react";
import { useTranslate, type MessageKey } from "../../i18n/i18n.tsx";
import { NATION_NAME_KEYS, unitNameKey } from "../../i18n/names.ts";
import { TILE, unitCanvas } from "../../map/textures.ts";
import type { UiAction } from "../../state/uiReducer.ts";
import { drawField, ROLE_SPRITE, SIDE_COLORS, type BattleArt } from "./drawBattle.ts";

interface AttackPrepProps {
  readonly game: GameState;
  readonly preview: AssaultPreview;
  readonly dispatch: Dispatch<UiAction>;
}

interface Choice {
  readonly going: boolean;
  readonly entry: number;
  readonly wave: number;
}

const entryKey = (setup: BattleSetup, x: number): MessageKey => {
  const middle = Math.floor(setup.field.width / 2);
  return x < middle ? "prep.entry.0" : x === middle ? "prep.entry.1" : "prep.entry.2";
};

const WAVE_KEYS: readonly MessageKey[] = ["assault.wave.0", "assault.wave.1", "assault.wave.2"];

/** Escolhas iniciais: todos vão, nas entradas e ondas automáticas. */
const initialChoices = (preview: AssaultPreview): Record<string, Choice> => {
  const auto = autoPlace(preview.setup, "attack").attack;
  const choices: Record<string, Choice> = {};
  for (const c of preview.setup.combatants) {
    if (c.side !== "attack" || c.unitId === null) continue;
    const spot = auto.find((p) => p.id === c.id);
    choices[c.unitId] = { going: true, entry: spot?.entry ?? 0, wave: spot?.wave ?? 0 };
  }
  return choices;
};

/** Planejar o ataque: quem vai, por qual entrada e em que onda. A IA defende sozinha. */
export const AttackPrep = ({ game, preview, dispatch }: AttackPrepProps) => {
  const t = useTranslate();
  const { setup } = preview;
  const [choices, setChoices] = useState<Record<string, Choice>>(() => initialChoices(preview));
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const attacker = findPlayer(game, setup.attacker);
  const defender = findPlayer(game, setup.defender);
  const art: BattleArt = useMemo(
    () => ({ attackerNation: attacker?.nation ?? "portugal", defenderNation: defender?.nation ?? "england", campaign: game.campaign }),
    [attacker?.nation, defender?.nation, game.campaign]
  );
  const going = preview.candidates.filter((u) => choices[u.id]?.going === true);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context === null || context === undefined) return;
    context.imageSmoothingEnabled = false;
    drawField(context, setup, null, art);
    // Defesa: visível só com batedor; senão, a vila fica coberta.
    if (preview.defense === null) {
      context.fillStyle = "rgba(43, 33, 24, 0.35)";
      context.fillRect(0, TOWN_ROW * TILE, setup.field.width * TILE, (setup.field.height - TOWN_ROW) * TILE);
    } else {
      for (const spot of preview.defense) {
        const c = setup.combatants.find((x) => x.id === spot.id);
        if (c === undefined || c.reserve) continue;
        context.drawImage(unitCanvas(ROLE_SPRITE[c.role], art.defenderNation, art.campaign), spot.cell.x * TILE, spot.cell.y * TILE);
      }
    }
    // Atacantes da primeira onda em cada entrada, com um traço por tropa a mais.
    setup.field.entries.forEach((entry, index) => {
      const here = going.filter((u) => choices[u.id]?.entry === index);
      const first = here[0];
      if (first === undefined) return;
      context.drawImage(unitCanvas(first.kind, art.attackerNation, art.campaign), entry.x * TILE, entry.y * TILE + 2);
      context.fillStyle = SIDE_COLORS.attack;
      for (let i = 0; i < here.length; i++) context.fillRect(entry.x * TILE + 1 + i * 3, entry.y * TILE + TILE + 2, 2, 2);
    });
  }, [setup, art, preview.defense, going, choices]);

  const update = (unitId: string, change: Partial<Choice>): void => {
    const current = choices[unitId];
    if (current === undefined) return;
    setChoices({ ...choices, [unitId]: { ...current, ...change } });
  };
  const plan: AttackPlan[] = going.map((u) => ({ unitId: u.id, entry: choices[u.id]?.entry ?? 0, wave: choices[u.id]?.wave ?? 0 }));
  const ids = going.map((u) => u.id);
  const colony = findColony(game, preview.colonyId)?.name ?? "";

  return (
    <div className="battle-backdrop" role="dialog" aria-label={t("assault.title", { colony })}>
      <section className="battle">
        <header className="battle__header">
          <h1 className="battle__title">{t("assault.title", { colony })}</h1>
          <p className="battle__sides">
            <span style={{ color: SIDE_COLORS.attack }}>{t(NATION_NAME_KEYS[art.attackerNation])}</span>
            {" × "}
            <span style={{ color: SIDE_COLORS.defense }}>{t(NATION_NAME_KEYS[art.defenderNation])}</span>
          </p>
          <p className="battle__hint">{t(preview.defense === null ? "assault.blind" : "assault.scouted")}</p>
        </header>
        <div className="battle__field">
          <canvas
            ref={canvas}
            className="battle__canvas battle__canvas--plan"
            width={setup.field.width * TILE}
            height={setup.field.height * TILE}
            aria-label={t("assault.fieldLabel")}
          />
        </div>
        <ul className="assault__troops">
          {preview.candidates.map((unit) => {
            const choice = choices[unit.id];
            if (choice === undefined) return null;
            return (
              <li key={unit.id} className="assault__troop">
                <label className="assault__going">
                  <input type="checkbox" checked={choice.going} onChange={(e) => update(unit.id, { going: e.target.checked })} />
                  {t(unitNameKey(game.campaign, unit.kind))}
                  {unit.veteran && ` · ${t("assault.veteran")}`}
                </label>
                <span className="assault__entries" role="group" aria-label={t("assault.entry")}>
                  {setup.field.entries.map((entry, index) => (
                    <button
                      key={entry.x}
                      type="button"
                      className="ink-button ink-button--small"
                      aria-pressed={choice.entry === index}
                      disabled={!choice.going}
                      onClick={() => update(unit.id, { entry: index })}
                    >
                      {t(entryKey(setup, entry.x))}
                    </button>
                  ))}
                </span>
                <button
                  type="button"
                  className="ink-button ink-button--small"
                  disabled={!choice.going}
                  onClick={() => update(unit.id, { wave: (choice.wave + 1) % MAX_WAVES })}
                >
                  {t(WAVE_KEYS[choice.wave] ?? "assault.wave.0")}
                </button>
              </li>
            );
          })}
        </ul>
        <footer className="battle__controls">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "cancelAssault" })}>
            {t("assault.cancel")}
          </button>
          <button
            type="button"
            className="ink-button"
            disabled={ids.length === 0}
            onClick={() => dispatch({ type: "launchAssault", attackerIds: ids, colonyId: preview.colonyId, plan: null, live: false })}
          >
            {t("prep.resolve")}
          </button>
          <button
            type="button"
            className="ink-button ink-button--primary"
            disabled={ids.length === 0}
            onClick={() => dispatch({ type: "launchAssault", attackerIds: ids, colonyId: preview.colonyId, plan, live: true })}
          >
            {t("assault.go")}
          </button>
        </footer>
      </section>
    </div>
  );
};
