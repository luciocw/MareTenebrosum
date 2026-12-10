import type { GameState } from "@mare/engine";
import { useEffect, useState } from "react";
import { useTranslate } from "../i18n/i18n.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";
import { ActGoals } from "./ActGoals.tsx";
import { FIRST_STEPS, loadFirstSteps, saveFirstSteps, stepsDone, type FirstStep, type FirstStepsProgress } from "../state/firstSteps.ts";

const STEP_KEYS: Readonly<Record<FirstStep, MessageKey>> = {
  land: "firstSteps.land",
  found: "firstSteps.found",
  work: "firstSteps.work",
  build: "firstSteps.build",
  europe: "firstSteps.europe"
};

/** Guia dos primeiros passos: uma lista de objetivos que se marca sozinha. */
export const FirstSteps = ({ game, resetToken }: { readonly game: GameState; readonly resetToken: number }) => {
  const t = useTranslate();
  const [progress, setProgress] = useState<FirstStepsProgress>(loadFirstSteps);

  // "Rever as dicas" no menu recomeça o guia também.
  useEffect(() => {
    if (resetToken === 0) return;
    const fresh = { done: [], hidden: false };
    setProgress(fresh);
    saveFirstSteps(fresh);
  }, [resetToken]);

  const done = stepsDone(game, progress.done);
  useEffect(() => {
    if (done.length === progress.done.length) return;
    const next = { ...progress, done };
    setProgress(next);
    saveFirstSteps(next);
  }, [done, progress]);

  // Guia fechado: o lugar passa a mostrar as metas do ato atual.
  if (progress.hidden) return <ActGoals game={game} />;
  const hide = (): void => {
    const next = { ...progress, hidden: true };
    setProgress(next);
    saveFirstSteps(next);
  };
  const current = FIRST_STEPS.find((step) => !done.includes(step));

  return (
    <details className="first-steps">
      <summary>
        {current === undefined
          ? t("firstSteps.finished")
          : t("firstSteps.summary", { done: done.length, total: FIRST_STEPS.length, step: t(STEP_KEYS[current]) })}
      </summary>
      <ol className="first-steps__list">
        {FIRST_STEPS.map((step) => (
          <li key={step} className={done.includes(step) ? "first-steps__done" : undefined}>
            {done.includes(step) ? "✓ " : "○ "}
            {t(STEP_KEYS[step])}
          </li>
        ))}
      </ol>
      <button type="button" className="ink-button" onClick={hide}>
        {t(current === undefined ? "firstSteps.close" : "firstSteps.hide")}
      </button>
    </details>
  );
};
