import { findColony, findPlayer, findSettlement, findUnit } from "@mare/engine";
import { useCallback, useEffect, useReducer, useState } from "react";
import { MapView } from "./map/MapView.tsx";
import { clearAutosave, loadAutosave, writeAutosave } from "./state/storage.ts";
import { initialUiState, uiReducer } from "./state/uiReducer.ts";
import { ColonyScreen } from "./ui/ColonyScreen.tsx";
import { CouncilScreen } from "./ui/CouncilScreen.tsx";
import { DiplomacyScreen } from "./ui/DiplomacyScreen.tsx";
import { OutcomeScreen } from "./ui/OutcomeScreen.tsx";
import { EuropeScreen } from "./ui/EuropeScreen.tsx";
import { KingLetter } from "./ui/KingLetter.tsx";
import { SettlementDialog } from "./ui/SettlementDialog.tsx";
import { NewGameScreen } from "./ui/NewGameScreen.tsx";
import { OrdersPanel } from "./ui/OrdersPanel.tsx";
import { TopBar } from "./ui/TopBar.tsx";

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

export const App = () => {
  const [ui, dispatch] = useReducer(uiReducer, initialUiState);
  const [zoomRequest, setZoomRequest] = useState<{ step: number; id: number } | null>(null);
  const [savedGame, setSavedGame] = useState(loadAutosave);

  // Save automático a cada mudança na partida.
  useEffect(() => {
    if (ui.game !== null) writeAutosave(ui.game);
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
        return;
      }
      const step = KEY_STEPS[event.code];
      if (step !== undefined) {
        event.preventDefault();
        dispatch({ type: "step", dx: step.dx, dy: step.dy });
        return;
      }
      if (event.code === "Enter") dispatch({ type: "endTurn" });
      if (event.code === "KeyN" || event.code === "Tab") {
        event.preventDefault();
        dispatch({ type: "nextUnit" });
      }
      if (event.code === "Space") dispatch({ type: "skipUnit" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ui.game]);

  const onTileTap = useCallback((position: { x: number; y: number }) => dispatch({ type: "tapTile", position }), []);

  if (ui.game === null) {
    return (
      <NewGameScreen
        canResume={savedGame !== null}
        onResume={() => {
          if (savedGame !== null) dispatch({ type: "loadGame", game: savedGame });
        }}
        onStart={(nation) => {
          clearAutosave();
          setSavedGame(null);
          dispatch({ type: "newGame", nation, seed: Math.floor(Math.random() * 2 ** 31) });
        }}
      />
    );
  }

  const game = ui.game;
  const player = findPlayer(game, game.currentPlayerId);
  const selected = ui.selectedUnitId === null ? null : findUnit(game, ui.selectedUnitId);
  const openColony = ui.openColonyId === null ? null : findColony(game, ui.openColonyId);
  const openSettlement = ui.openSettlementId === null ? null : findSettlement(game, ui.openSettlementId);

  return (
    <div className="game">
      <MapView
        game={game}
        selectedUnitId={ui.selectedUnitId}
        focus={ui.focus}
        zoomRequest={zoomRequest}
        onTileTap={onTileTap}
      />
      <TopBar
        nation={player?.nation ?? "portugal"}
        year={game.year}
        turn={game.turn}
        gold={player?.gold ?? 0}
        taxRate={player?.taxRate ?? 0}
        onEurope={() => dispatch({ type: "openEurope" })}
        onDiplomacy={() => dispatch({ type: "openDiplomacy" })}
        onCouncil={() => dispatch({ type: "openCouncil" })}
        onZoom={(step) => setZoomRequest((previous) => ({ step, id: (previous?.id ?? 0) + 1 }))}
        onNewGame={() => {
          setSavedGame(game);
          dispatch({ type: "abandonGame" });
        }}
      />
      <OrdersPanel game={game} selected={selected} journal={ui.journal} dispatch={dispatch} />
      {openColony !== null && <ColonyScreen game={game} colony={openColony} pickId={ui.colonyPickId} journal={ui.journal} dispatch={dispatch} />}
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
      {player?.taxDemand != null && <KingLetter demand={player.taxDemand} currentRate={player.taxRate} dispatch={dispatch} />}
    </div>
  );
};
