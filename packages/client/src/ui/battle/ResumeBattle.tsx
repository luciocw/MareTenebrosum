import { findColony, findPlayer, type GameState, type PendingBattle } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate } from "../../i18n/i18n.tsx";
import { NATION_NAME_KEYS } from "../../i18n/names.ts";
import type { UiAction } from "../../state/uiReducer.ts";

interface ResumeBattleProps {
  readonly game: GameState;
  readonly battle: PendingBattle;
  readonly dispatch: Dispatch<UiAction>;
}

/** Batalha começada e interrompida (o app fechou no meio): continuar ou resolver automaticamente. */
export const ResumeBattle = ({ game, battle, dispatch }: ResumeBattleProps) => {
  const t = useTranslate();
  const colony = findColony(game, battle.setup.colonyId)?.name ?? "";
  const enemyId = battle.resolver === battle.setup.attacker ? battle.setup.defender : battle.setup.attacker;
  const enemy = t(NATION_NAME_KEYS[findPlayer(game, enemyId)?.nation ?? "england"]);
  const colonyId = battle.setup.colonyId;
  return (
    <div className="letter-backdrop" role="alertdialog" aria-label={t("resume.title", { colony })}>
      <article className="letter">
        <h1 className="letter__title">{t("resume.title", { colony })}</h1>
        <p className="letter__body">{t("resume.body", { colony, nation: enemy })}</p>
        <div className="letter__actions">
          <button type="button" className="ink-button" onClick={() => dispatch({ type: "defendBattle", colonyId, defense: null })}>
            {t("prep.resolve")}
          </button>
          <button type="button" className="ink-button ink-button--primary" onClick={() => dispatch({ type: "playBattle", colonyId })}>
            {t("resume.continue")}
          </button>
        </div>
      </article>
    </div>
  );
};
