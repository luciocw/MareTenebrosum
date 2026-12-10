import { actProgress, type ActGoalId, type ActId, type GameState } from "@mare/engine";
import { useTranslate } from "../i18n/i18n.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";

const ACT_KEYS: Readonly<Record<ActId, MessageKey>> = {
  arrival: "acts.arrival",
  prosperity: "acts.prosperity",
  rupture: "acts.rupture"
};

const GOAL_KEYS: Readonly<Record<ActGoalId, MessageKey>> = {
  colonies: "acts.goal.colonies",
  colonists: "acts.goal.colonists",
  buildings: "acts.goal.buildings",
  council: "acts.goal.council",
  rebels: "acts.goal.rebels",
  readiness: "acts.goal.readiness",
  declare: "acts.goal.declare"
};

/** Metas do ato atual: dão um objetivo próximo durante toda a campanha. Some depois da declaração. */
export const ActGoals = ({ game }: { readonly game: GameState }) => {
  const t = useTranslate();
  if (game.mode.kind !== "campaign" || game.outcome !== null) return null;
  const progress = actProgress(game, game.currentPlayerId);
  if (progress.finished) return null;
  const done = progress.goals.filter((g) => g.done).length;
  return (
    <details className="first-steps">
      <summary>{t("acts.summary", { number: progress.number, act: t(ACT_KEYS[progress.act]), done, total: progress.goals.length })}</summary>
      <ol className="first-steps__list">
        {progress.goals.map((goal) => (
          <li key={goal.id} className={goal.done ? "first-steps__done" : undefined}>
            {goal.done ? "✓ " : "○ "}
            {t(GOAL_KEYS[goal.id], { target: goal.target })}
            {!goal.done && goal.id !== "declare" && <span className="numeral"> {goal.current}/{goal.target}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
};
