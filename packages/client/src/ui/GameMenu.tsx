import { Hotkey } from "./Hotkey.tsx";
import { HOTKEY_HELP } from "../state/hotkeys.ts";
import { useTranslate } from "../i18n/i18n.tsx";
import type { GameState } from "@mare/engine";
import type { BattleMode } from "../state/battlePrefs.ts";
import { AchievementsList } from "./AchievementsList.tsx";
import { SaveExport } from "./SaveTransfer.tsx";
import { LanguagePicker } from "./LanguagePicker.tsx";

interface GameMenuProps {
  readonly soundOn: boolean;
  readonly onToggleSound: () => void;
  readonly battleMode: BattleMode;
  readonly onBattleMode: () => void;
  readonly onResetHints: () => void;
  readonly onKeyboardHelp: () => void;
  readonly onNewGame: () => void;
  readonly onExit: () => void;
  readonly onClose: () => void;
  readonly game: GameState;
}

const BATTLE_MODE_KEYS = {
  always: "menu.battlesAlways",
  big: "menu.battlesBig",
  auto: "menu.battlesAuto"
} as const;

/** Menu do jogo: som, batalhas, dicas e nova partida. */
export const GameMenu = ({ soundOn, onToggleSound, battleMode, onBattleMode, onResetHints, onKeyboardHelp, onNewGame, onExit, onClose, game }: GameMenuProps) => {
  const t = useTranslate();
  return (
    <div className="letter-backdrop" role="dialog" aria-label={t("menu.title")} onClick={onClose}>
      <nav className="letter game-menu" onClick={(event) => event.stopPropagation()}>
        <h1 className="letter__title">{t("menu.title")}</h1>
        <LanguagePicker />
        <button type="button" className="ink-button" aria-pressed={soundOn} onClick={onToggleSound}>
          {t(soundOn ? "menu.soundOn" : "menu.soundOff")}
        </button>
        <button type="button" className="ink-button" onClick={onBattleMode}>
          {t(BATTLE_MODE_KEYS[battleMode])}
        </button>
        <button type="button" className="ink-button" onClick={onKeyboardHelp}>
          {t("keys.open")}
          <Hotkey letter={HOTKEY_HELP} />
        </button>
        <SaveExport game={game} />
        <details className="game-menu__achievements">
          <summary className="ink-button">{t("ach.title")}</summary>
          <AchievementsList />
        </details>
        <button type="button" className="ink-button" onClick={onResetHints}>
          {t("menu.hints")}
        </button>
        <button type="button" className="ink-button" onClick={onNewGame}>
          {t("action.newGame")}
        </button>
        <button type="button" className="ink-button" onClick={onExit}>
          {t("menu.exit")}
        </button>
        <button type="button" className="wax-seal wax-seal--wide" onClick={onClose}>
          {t("menu.close")}
        </button>
      </nav>
    </div>
  );
};
