import {
  abilityStatus,
  acceptedOrders,
  findColony,
  findPlayer,
  simulateBattle,
  TICKS_PER_SECOND,
  VETERAN_KNOCKOUTS,
  type BattleOrder,
  type BattleOrderKind,
  type BattlePlacement,
  type BattleSetup,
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
  /** A partida (para nomes e nações). */
  readonly game: GameState;
  readonly setup: BattleSetup;
  readonly placement: BattlePlacement;
  /** Ordens já dadas (numa reprodução) ou nenhuma (ao vivo). */
  readonly orders: readonly BattleOrder[];
  /** Jogador que assiste: define o que é vitória e derrota e quais habilidades aparecem. */
  readonly viewer: string;
  /** Ao vivo: o jogador pode usar as habilidades; o resultado só vale ao fechar. */
  readonly live: boolean;
  /** Abrir já no fim (resolução automática). */
  readonly startAtEnd?: boolean;
  /** Fecha a tela, devolvendo as ordens dadas. */
  readonly onClose: (orders: readonly BattleOrder[]) => void;
}

const ABILITIES: Readonly<Record<BattleSide, readonly BattleOrderKind[]>> = {
  defense: ["volley", "militia"],
  attack: ["charge", "retreat"]
};

/** Recargas maiores que isto significam "não volta mais nesta batalha". */
const MAX_COOLDOWN = 60 * TICKS_PER_SECOND;

/**
 * Tela da batalha: reproduz a simulação com velocidade normal ou 2×, pausa e "pular para o fim".
 * Ao vivo, as habilidades entram como ordens com hora marcada e a simulação roda de novo do início.
 */
export const BattleScreen = ({ game, setup, placement, orders: given, viewer, live, startAtEnd = false, onClose }: BattleScreenProps) => {
  const t = useTranslate();
  const [orders, setOrders] = useState<readonly BattleOrder[]>(given);
  // Ao vivo, o computador comanda o outro lado (a mesma regra de resolvePendingBattle).
  const viewerSide: BattleSide | null = viewer === setup.attacker ? "attack" : viewer === setup.defender ? "defense" : null;
  const autoSide: BattleSide = viewerSide === "defense" ? "attack" : "defense";
  const replay = useMemo(
    () => simulateBattle(setup, placement, orders, { record: true, auto: live ? [autoSide] : [] }),
    [setup, placement, orders, live, autoSide]
  );
  const tracks = useMemo(() => buildTracks(replay.frames), [replay.frames]);
  const total = Math.max(1, replay.frames.length - 1);
  const [tick, setTick] = useState(startAtEnd ? Number.MAX_SAFE_INTEGER : 0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const now = Math.min(tick, total);
  const finished = now >= total;
  const { result } = replay;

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
    let frame = requestAnimationFrame(function advance(moment) {
      const elapsed = Math.min(250, moment - last);
      last = moment;
      setTick((current) => Math.min(total, current + (elapsed / 1000) * TICKS_PER_SECOND * speed));
      frame = requestAnimationFrame(advance);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, finished, speed, total]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context === null || context === undefined) return;
    drawBattle(context, setup, replay.frames, tracks, now, art);
  }, [setup, replay.frames, tracks, now, art]);

  const colony = findColony(game, setup.colonyId)?.name ?? "";
  const mySide = viewerSide;
  const won = mySide !== null && result.winner === mySide;
  const fallen = (side: BattleSide): number =>
    result.fighters.filter((f) => f.down && setup.combatants.some((c) => c.id === f.id && c.side === side && c.unitId !== null && c.role !== "militia")).length;
  const veterans = result.fighters.filter((f) => {
    const c = setup.combatants.find((x) => x.id === f.id);
    return c?.side === mySide && (c.role === "musket" || c.role === "regular") && !f.down && f.knockouts >= VETERAN_KNOCKOUTS;
  }).length;
  const enemySide: BattleSide = mySide === "defense" ? "attack" : "defense";
  const seconds = Math.floor(now / TICKS_PER_SECOND);

  // Habilidade usada agora vale a partir do próximo passo: o que já passou não muda.
  const nextTick = Math.floor(now) + 1;
  const accepted = acceptedOrders(setup, orders);
  const use = (kind: BattleOrderKind): void => {
    setOrders([...orders, { tick: nextTick, kind }]);
    setPlaying(true);
  };
  const abilities = live && mySide !== null && !finished ? ABILITIES[mySide] : [];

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
              {result.militiaCalled && mySide === "defense" && <p>{t("battle.militiaCost")}</p>}
            </div>
          )}
        </div>
        {abilities.length > 0 && (
          <div className="battle__abilities" role="group" aria-label={t("battle.abilities")}>
            {abilities.map((kind) => {
              const status = abilityStatus(setup, accepted, kind, nextTick);
              if (!status.available) return null;
              const name = t(`battle.ability.${kind}`);
              const label = status.wait > MAX_COOLDOWN ? t("battle.ability.used", { name }) : status.wait > 0 ? `${name} · ${Math.ceil(status.wait / TICKS_PER_SECOND)} s` : name;
              return (
                <button
                  key={kind}
                  type="button"
                  className="ink-button battle__ability"
                  disabled={status.wait > 0}
                  title={t(`battle.ability.${kind}.hint`)}
                  onClick={() => use(kind)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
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
            <button type="button" className="ink-button ink-button--primary" onClick={() => onClose(orders)}>
              {t("battle.close")}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
};
