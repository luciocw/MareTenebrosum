import { assaultPreview, dailyChallenge, findColony, findPlayer, findSettlement, findUnit, score, seasonOf, weatherOf } from "@mare/engine";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { buzz } from "./audio/haptics.ts";
import { isSoundEnabled, playCue, setSoundEnabled, startMusic } from "./audio/sound.ts";
import { cueFor } from "./state/cues.ts";
import { loadSeenHints, nextHint, saveSeenHints, type HintId } from "./state/tutorial.ts";
import { GameMenu } from "./ui/GameMenu.tsx";
import { KeyboardHelp } from "./ui/KeyboardHelp.tsx";
import { RouteEditor } from "./ui/RouteEditor.tsx";
import { TileCard } from "./ui/TileCard.tsx";
import { PilotHint } from "./ui/PilotHint.tsx";
import { MapView } from "./map/MapView.tsx";
import { clearAutosave, dailyBest, loadAutosave, saveDailyScore, todayKey, writeAutosave } from "./state/storage.ts";
import { initialUiState, uiReducer } from "./state/uiReducer.ts";
import { LETTER_ACTIONS } from "./state/hotkeys.ts";
import { ColonyScreen } from "./ui/ColonyScreen.tsx";
import { CouncilScreen } from "./ui/CouncilScreen.tsx";
import { DiplomacyScreen } from "./ui/DiplomacyScreen.tsx";
import { OutcomeScreen } from "./ui/OutcomeScreen.tsx";
import { EuropeScreen } from "./ui/EuropeScreen.tsx";
import { KingLetter } from "./ui/KingLetter.tsx";
import { RivalLetter } from "./ui/RivalLetter.tsx";
import { EventLetter } from "./ui/EventLetter.tsx";
import { CrownBanner, CrownLetter } from "./ui/CrownLetter.tsx";
import { TurnAgenda } from "./ui/TurnAgenda.tsx";
import { FirstSteps } from "./ui/FirstSteps.tsx";
import { HandoffScreen } from "./ui/HandoffScreen.tsx";
import { SettlementDialog } from "./ui/SettlementDialog.tsx";
import { NewGameScreen } from "./ui/NewGameScreen.tsx";
import { OrdersPanel } from "./ui/OrdersPanel.tsx";
import { TopBar } from "./ui/TopBar.tsx";
import { BattleScreen } from "./ui/battle/BattleScreen.tsx";
import { DefensePrep } from "./ui/battle/DefensePrep.tsx";
import { AttackPrep } from "./ui/battle/AttackPrep.tsx";
import { AutoBattle } from "./ui/battle/AutoBattle.tsx";
import { loadBattleMode, nextBattleMode, playsBattle, saveBattleMode } from "./state/battlePrefs.ts";
import { ResumeBattle } from "./ui/battle/ResumeBattle.tsx";

/** Teclas de direção (setas e teclado numérico) → passo no mapa. */
const KEY_STEPS: Readonly<Record<string, { readonly dx: number; readonly dy: number }>> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  Numpad8: { dx: 0, dy: -1 },
  Numpad2: { dx: 0, dy: 1 },
  Numpad4: { dx: -1, dy: 0 },
  Numpad6: { dx: 1, dy: 0 },
  Numpad7: { dx: -1, dy: -1 },
  Numpad9: { dx: 1, dy: -1 },
  Numpad1: { dx: -1, dy: 1 },
  Numpad3: { dx: 1, dy: 1 }
};

/** Atalhos de uma letra (a tabela completa fica em KeyboardHelp). */

export const App = () => {
  const [ui, dispatch] = useReducer(uiReducer, initialUiState);
  const [zoomRequest, setZoomRequest] = useState<{ step: number; id: number } | null>(null);
  const [savedGame, setSavedGame] = useState(loadAutosave);
  const today = todayKey();
  const [menuOpen, setMenuOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundEnabled);
  const [battleMode, setBattleMode] = useState(loadBattleMode);
  const [seenHints, setSeenHints] = useState<readonly HintId[]>(loadSeenHints);
  const [stepsReset, setStepsReset] = useState(0);
  const previousUi = useRef(ui);

  // Sons: compara o estado antes e depois de cada ação.
  useEffect(() => {
    const cue = cueFor(previousUi.current, ui);
    previousUi.current = ui;
    if (cue !== null) {
      playCue(cue);
      if (isSoundEnabled()) buzz(cue);
    }
  }, [ui]);

  // O navegador só libera áudio depois do primeiro toque: a música começa aí.
  useEffect(() => {
    const unlock = (): void => startMusic();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  const markHintSeen = (hint: HintId): void => {
    const seen = [...seenHints, hint];
    setSeenHints(seen);
    saveSeenHints(seen);
  };

  // Save automático a cada mudança na partida.
  useEffect(() => {
    if (ui.game !== null) writeAutosave(ui.game);
  }, [ui.game]);

  // Fim do desafio do dia: guarda o recorde neste aparelho.
  useEffect(() => {
    const game = ui.game;
    if (game === null || game.outcome === null || game.mode.kind !== "expedition" || game.mode.daily === null) return;
    saveDailyScore(game.mode.daily, score(game, game.currentPlayerId));
  }, [ui.game]);

  // Atalhos de teclado para quem joga no desktop.
  useEffect(() => {
    if (ui.game === null) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.code === "Escape") {
        dispatch({ type: "closeColony" });
        dispatch({ type: "closeEurope" });
        dispatch({ type: "closeSettlement" });
        dispatch({ type: "closeDiplomacy" });
        dispatch({ type: "closeCouncil" });
        dispatch({ type: "closeKeyboardHelp" });
        dispatch({ type: "closeActions" });
        dispatch({ type: "closeInspect" });
        dispatch({ type: "closeRouteEditor" });
        dispatch({ type: "cancelEndTurn" });
        dispatch({ type: "closeBattle" });
        dispatch({ type: "cancelAssault" });
        setMenuOpen(false);
        return;
      }
      // Com uma tela aberta, ou com o foco num botão/campo, as teclas são dela — senão Enter
      // num botão faria a ação do botão e ainda encerraria o turno.
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("button, input, select, textarea, a") !== null) return;
      // A folha "Mais" mostra as letras das ordens: com ela aberta, a letra fecha a folha e age.
      const sheetOpen = document.querySelector(".sheet-backdrop") !== null;
      if (document.querySelector('[role="dialog"]:not(.sheet-backdrop), [role="alertdialog"]') !== null) return;
      if (sheetOpen) {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        const sheetAction = event.code === "KeyM" ? null : LETTER_ACTIONS[event.code];
        if (event.code === "KeyM") dispatch({ type: "closeActions" });
        if (sheetAction !== undefined && sheetAction !== null) {
          dispatch({ type: "closeActions" });
          dispatch(sheetAction);
        }
        return;
      }
      const step = KEY_STEPS[event.code];
      if (step !== undefined) {
        event.preventDefault();
        dispatch({ type: "step", dx: step.dx, dy: step.dy });
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Space" || event.code === "Enter" || event.code === "NumpadEnter") {
        event.preventDefault();
        dispatch({ type: "requestEndTurn" });
        return;
      }
      if (event.code === "KeyN" || event.code === "Tab") {
        event.preventDefault();
        dispatch({ type: "nextUnit" });
        return;
      }
      if (event.key === "?" || event.code === "KeyH") {
        dispatch({ type: "openKeyboardHelp" });
        return;
      }
      if (event.key === "+" || event.key === "=" || event.key === "-") {
        setZoomRequest((previous) => ({ step: event.key === "-" ? -1 : 1, id: (previous?.id ?? 0) + 1 }));
        return;
      }
      if (event.code === "KeyM") {
        dispatch({ type: "openActions" });
        return;
      }
      const action = LETTER_ACTIONS[event.code];
      if (action !== undefined) dispatch(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ui.game]);

  const onTileTap = useCallback((position: { x: number; y: number }) => dispatch({ type: "tapTile", position }), []);

  if (ui.game === null) {
    return (
      <NewGameScreen
        saved={savedGame}
        onResume={() => {
          if (savedGame !== null) dispatch({ type: "loadGame", game: savedGame });
        }}
        onStart={(nation, campaign, mode, secondNation, pace) => {
          clearAutosave();
          setSavedGame(null);
          dispatch({ type: "newGame", nation, campaign, mode, secondNation, pace, seed: Math.floor(Math.random() * 2 ** 31) });
        }}
        today={today}
        todayBest={dailyBest(today)}
        onImport={(game) => {
          // A partida trazida de outro aparelho passa a ser a salva neste.
          writeAutosave(game);
          setSavedGame(game);
          dispatch({ type: "loadGame", game });
        }}
        onDaily={() => {
          // O desafio substitui a partida salva (o título já avisa ao recomeçar).
          const daily = dailyChallenge(today);
          clearAutosave();
          setSavedGame(null);
          dispatch({ type: "newGame", nation: daily.nation, campaign: daily.campaign, mode: daily.mode, seed: daily.seed, secondNation: null });
        }}
      />
    );
  }

  const game = ui.game;
  const player = findPlayer(game, game.currentPlayerId);
  const selected = ui.selectedUnitId === null ? null : findUnit(game, ui.selectedUnitId);
  const openColony = ui.openColonyId === null ? null : findColony(game, ui.openColonyId);
  const openSettlement = ui.openSettlementId === null ? null : findSettlement(game, ui.openSettlementId);
  const screenOpen =
    openColony !== null ||
    openSettlement !== null ||
    ui.councilOpen ||
    ui.diplomacyOpen ||
    ui.europeOpen ||
    ui.keyboardHelpOpen ||
    ui.actionSheetOpen ||
    ui.inspect !== null ||
    ui.routeEditor !== null ||
    menuOpen ||
    ui.battle !== null ||
    player?.taxDemand != null ||
    player?.rivalDemand != null ||
    (game.outcome !== null && !ui.outcomeDismissed);
  // Batalha marcada que este jogador precisa jogar (defender a colônia, ou um ataque começado).
  const pending = ui.handoff || ui.battle !== null ? null : (game.pendingBattles.find((b) => b.resolver === game.currentPlayerId) ?? null);
  const playing = pending !== null && ui.live === pending.setup.colonyId ? pending : null;
  const defense = pending !== null && playing === null && pending.defense === null ? pending : null;
  const resume = pending !== null && playing === null && pending.defense !== null ? pending : null;
  const assault = ui.assault === null ? null : assaultPreview(game, ui.assault.attackerId, ui.assault.target);
  const hint = screenOpen || pending !== null || assault !== null ? null : nextHint(game, seenHints);

  return (
    <div className="game">
      <MapView
        game={game}
        selectedUnitId={ui.selectedUnitId}
        preview={ui.pendingMove}
        focus={ui.focus}
        zoomRequest={zoomRequest}
        onTileTap={onTileTap}
        onUnitDrag={(position) => dispatch({ type: "dragMove", position })}
        onTileHold={(position) => dispatch({ type: "holdTile", position })}
      />
      <TopBar
        nation={player?.nation ?? "portugal"}
        year={game.year}
        turn={game.turn}
        season={seasonOf(game.turn)}
        weather={weatherOf(game)}
        lastTurn={game.mode.kind === "expedition" ? game.mode.turns : null}
        gold={player?.gold ?? 0}
        taxRate={player?.taxRate ?? 0}
        onEurope={() => dispatch({ type: "openEurope" })}
        onDiplomacy={() => dispatch({ type: "openDiplomacy" })}
        onCouncil={() => dispatch({ type: "openCouncil" })}
        onZoom={(step) => setZoomRequest((previous) => ({ step, id: (previous?.id ?? 0) + 1 }))}
        onMenu={() => setMenuOpen(true)}
      />
      <OrdersPanel
        game={game}
        selected={selected}
        journal={ui.journal}
        confirmEndTurn={ui.confirmEndTurn}
        actionSheetOpen={ui.actionSheetOpen}
        canUndo={ui.undo !== null}
        dispatch={dispatch}
      />
      {openColony !== null && <ColonyScreen key={`${openColony.id}:${ui.colonyTab}`} game={game} colony={openColony} pickId={ui.colonyPickId} initialTab={ui.colonyTab} journal={ui.journal} dispatch={dispatch} />}
      {openSettlement !== null && (
        <SettlementDialog
          game={game}
          settlement={openSettlement}
          unit={selected}
          confirmAttack={ui.confirmAttack}
          journal={ui.journal}
          dispatch={dispatch}
        />
      )}
      {ui.inspect !== null && <TileCard game={game} position={ui.inspect} onClose={() => dispatch({ type: "closeInspect" })} />}
      {ui.routeEditor !== null && <RouteEditor game={game} editor={ui.routeEditor} journal={ui.journal} dispatch={dispatch} />}
      {ui.keyboardHelpOpen && <KeyboardHelp onClose={() => dispatch({ type: "closeKeyboardHelp" })} />}
      {hint !== null && <PilotHint hint={hint} campaign={game.campaign} onDismiss={() => markHintSeen(hint)} />}
      {menuOpen && (
        <GameMenu
          game={game}
          soundOn={soundOn}
          battleMode={battleMode}
          onBattleMode={() => {
            const next = nextBattleMode(battleMode);
            saveBattleMode(next);
            setBattleMode(next);
          }}
          onKeyboardHelp={() => {
            setMenuOpen(false);
            dispatch({ type: "openKeyboardHelp" });
          }}
          onToggleSound={() => {
            setSoundEnabled(!soundOn);
            setSoundOn(!soundOn);
          }}
          onResetHints={() => {
            setSeenHints([]);
            saveSeenHints([]);
            setStepsReset((n) => n + 1);
            setMenuOpen(false);
          }}
          onNewGame={() => {
            setMenuOpen(false);
            setSavedGame(game);
            dispatch({ type: "abandonGame" });
          }}
          onExit={() => {
            // A partida fica salva: na tela inicial, "Retomar viagem" volta a ela.
            setMenuOpen(false);
            setSavedGame(game);
            dispatch({ type: "abandonGame" });
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {ui.councilOpen && <CouncilScreen game={game} confirmDeclare={ui.confirmDeclare} journal={ui.journal} dispatch={dispatch} />}
      {game.outcome !== null && !ui.outcomeDismissed && (
        <OutcomeScreen
          game={game}
          dispatch={dispatch}
          onNewGame={() => {
            setSavedGame(null);
            clearAutosave();
            dispatch({ type: "abandonGame" });
          }}
        />
      )}
      {ui.diplomacyOpen && <DiplomacyScreen game={game} journal={ui.journal} dispatch={dispatch} />}
      {ui.europeOpen && <EuropeScreen game={game} shipId={ui.europeShipId} journal={ui.journal} dispatch={dispatch} />}
      {player?.taxDemand != null && <KingLetter demand={player.taxDemand} currentRate={player.taxRate} nation={player.nation} dispatch={dispatch} />}
      {player?.taxDemand == null && player?.rivalDemand != null && <RivalLetter game={game} demand={player.rivalDemand} dispatch={dispatch} />}
      {ui.handoff && <HandoffScreen game={game} dispatch={dispatch} />}
      {player?.taxDemand == null && player?.rivalDemand == null && player?.crownRequest != null && !player.crownRequest.accepted && (
        <CrownLetter request={player.crownRequest} nation={player.nation} dispatch={dispatch} />
      )}
      {player != null && <CrownBanner game={game} player={player} />}
      {ui.battle !== null && (
        <BattleScreen
          game={game}
          setup={ui.battle.setup}
          placement={ui.battle.placement}
          orders={ui.battle.orders}
          viewer={game.currentPlayerId}
          live={false}
          startAtEnd={ui.battleAtEnd}
          onClose={() => dispatch({ type: "closeBattle" })}
        />
      )}
      {playing !== null && (
        <BattleScreen
          key={playing.setup.colonyId}
          game={game}
          setup={playing.setup}
          placement={{ defense: playing.defense ?? [], attack: playing.attack }}
          orders={[]}
          viewer={game.currentPlayerId}
          live
          onClose={(orders) => dispatch({ type: "finishBattle", colonyId: playing.setup.colonyId, orders })}
        />
      )}
      {resume !== null && <ResumeBattle game={game} battle={resume} dispatch={dispatch} />}
      {assault !== null &&
        (playsBattle(battleMode, assault.setup) ? (
          <AttackPrep key={assault.colonyId} game={game} preview={assault} dispatch={dispatch} />
        ) : (
          <AutoBattle
            key={`attack:${assault.colonyId}`}
            action={{ type: "launchAssault", attackerIds: assault.candidates.map((u) => u.id), colonyId: assault.colonyId, plan: null, live: false }}
            dispatch={dispatch}
          />
        ))}
      {defense !== null &&
        (playsBattle(battleMode, defense.setup) ? (
          <DefensePrep key={defense.setup.colonyId} game={game} battle={defense} dispatch={dispatch} />
        ) : (
          <AutoBattle
            key={`defense:${defense.setup.colonyId}`}
            action={{ type: "defendBattle", colonyId: defense.setup.colonyId, defense: null }}
            dispatch={dispatch}
          />
        ))}
      {!screenOpen && pending === null && hint === null && <FirstSteps game={game} resetToken={stepsReset} />}
      {!screenOpen && pending === null && hint === null && <TurnAgenda game={game} dispatch={dispatch} />}
      {player?.taxDemand == null && player?.rivalDemand == null && player?.pendingEvent != null && (
        <EventLetter game={game} event={player.pendingEvent} gold={player.gold} dispatch={dispatch} />
      )}
    </div>
  );
};
