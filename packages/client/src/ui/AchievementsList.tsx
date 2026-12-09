import { useTranslate } from "../i18n/i18n.tsx";
import { ACHIEVEMENT_KEYS, ACHIEVEMENTS, loadAchievements } from "../state/achievements.ts";

/** Todas as conquistas, com as já cumpridas marcadas. */
export const AchievementsList = () => {
  const t = useTranslate();
  const unlocked = loadAchievements();
  return (
    <ul className="achievements">
      {ACHIEVEMENTS.map((id) => {
        const done = unlocked.includes(id);
        return (
          <li key={id} className={done ? "achievements__item achievements__item--done" : "achievements__item"}>
            <span aria-hidden="true">{done ? "★" : "☆"}</span> <strong>{t(ACHIEVEMENT_KEYS[id].name)}</strong>
            <span className="achievements__text">{t(ACHIEVEMENT_KEYS[id].text)}</span>
          </li>
        );
      })}
    </ul>
  );
};
