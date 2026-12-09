import {
  findColony,
  findPlayer,
  simulateBattle,
  TICKS_PER_SECOND,
  VETERAN_KNOCKOUTS,
  type BattleRecord,
  type BattleSide,
  type GameState
} from "@mare/engine";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslate } from "../../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../../i18n/names.ts";
import { TILE } from "../../map/textures.ts";
import { drawBattle, SIDE_COLORS } from "./drawBattle.ts";
import { buildTracks } from "./replay.ts";

interface BattleScreenProps {
  /** A partida depois da batalha (para nomes e veteranos). */
  readonly game: GameState;
  readonly record: BattleRecord;
  /** Jogador que assiste: define o que é vitória e derrota. */
  readonly viewer: string;
  readonly onClose: () => void;
  /** Abrir já no fim (resolução automática). */
  readonly startAtEnd?: boolean;
}

/** Tela que reproduz a batalha: velocidade normal ou 2×, pausa e "pular para o fim". */
export const BattleScreen = ({ game, record, viewer, onClose, startAtEnd = false }: BattleScreenProps) => {
  const t = useTranslate();
  const { setup, result } = record;
  const replay = useMemo(() => simulateBattle(setup, record.placement, record.orders, { record: true }), [setup, record.placement, record.orders]);
  const tracks = useMemo(() => buildTracks(replay.frames), [replay.frames]);
  const total = Math.max(1, replay.frames.length - 1);
  const [tick, setTick] = useState(startAtEnd ? total : 0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const finished = tick >= total;

  const attacker = findPlayer(game, setup.attacker);
  const defender = findPlayer(game, setup.defender);
  const art = useMemo(
    () => ({ attackerNation: attacker?.nation ?? "portugal", defenderNation: defender?.nation ?? "england", campaign: game.campaign }),
    [attacker?.nation, defender?.nation, game.campaign]
  );

  // Relógio da reprodução: avança 10 passos por segundo (vezes a velocidade).
  useEffect(() => {
    if (!playing || finished) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function advance(now) {
      const elapsed = Math.min(250, now - last);
      last = now;
      setTick((current) => Math.min(total, current + (elapsed / 1000) * TICKS_PER_SECOND * speed));
      frame = requestAnimationFrame(advance);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, finished, speed, total]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context === null || context === undefined) return;
    drawBattle(context, setup, replay.frames, tracks, tick, art);
  }, [setup, replay.frames, tracks, tick, art]);

  const colony = findColony(game, setup.colonyId)?.name ?? "";
  const mySide: BattleSide | null = viewer === setup.attacker ? "attack" : viewer === setup.defender ? "defense" : null;
  const won = mySide !== null && result.winner === mySide;
  const fallen = (side: BattleSide): number =>
    result.fighters.filter((f) => f.down && setup.combatants.some((c) => c.id === f.id && c.side === side && c.role !== "militia")).length;
  const veterans = result.fighters.filter((f) => {
    const c = setup.combatants.find((x) => x.id === f.id);
    return c?.side === mySide && (c.role === "musket" || c.role === "regular") && !f.down && f.knockouts >= VETERAN_KNOCKOUTS;
  }).length;
  const enemySide: BattleSide = mySide === "defense" ? "attack" : "defense";
  const seconds = Math.floor(tick / TICKS_PER_SECOND);

  return (
    <div className="battle-backdrop" role="dialog" aria-label={t("battle.title", { colony })}>
      <section className="battle">
        <header className="battle__header">
          <h1 className="battle__title">{t("battle.title", { colony })}</h1>
          <p className="battle__sides">
            <span style={{ color: SIDE_COLORS.attack }}>{t(NATION_NAME_KEYS[art.attackerNation])}</span>
            {" × "}
            <span style={{ color: SIDE_COLORS.defense }}>{t(NATION_NAME_KEYS[art.defenderNation])}</span>
          </p>
        </header>
        <div className="battle__field">
          <canvas
            ref={canvas}
            className="battle__canvas"
            width={setup.field.width * TILE}
            height={setup.field.height * TILE}
            aria-label={t("battle.fieldLabel")}
          />
          {finished && (
            <div className={`battle__result ${won ? "battle__result--won" : "battle__result--lost"}`} role="status">
              <h2>{t(won ? "battle.won" : "battle.lost")}</h2>
              <p>{t(`battle.end.${result.end}.${result.winner}`, { colony })}</p>
              <p>{t("battle.fallen", { ours: mySide === null ? 0 : fallen(mySide), theirs: fallen(enemySide) })}</p>
              {veterans > 0 && <p>{t("battle.veterans", { count: veterans })}</p>}
            </div>
          )}
        </div>
        <footer className="battle__controls">
          <span className="battle__clock" aria-live="off">
            {t("battle.clock", { seconds })}
          </span>
          {!finished && (
            <>
              <button type="button" className="ink-button" onClick={() => setPlaying(!playing)}>
                {t(playing ? "battle.pause" : "battle.play")}
              </button>
              <button type="button" className="ink-button" aria-pressed={speed === 2} onClick={() => setSpeed(speed === 1 ? 2 : 1)}>
                {speed === 1 ? "2×" : "1×"}
              </button>
              <button type="button" className="ink-button" onClick={() => setTick(total)}>
                {t("battle.skip")}
              </button>
            </>
          )}
          {finished && (
            <button type="button" className="ink-button ink-button--primary" onClick={onClose}>
              {t("battle.close")}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
};
