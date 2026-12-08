import { useTranslate, type Translate } from "../i18n/i18n.tsx";
import type { JournalEntry } from "../state/uiReducer.ts";

export const translateEntry = (t: Translate, entry: JournalEntry): string => {
  const translated: Record<string, string | number> = { ...entry.params };
  for (const [name, key] of Object.entries(entry.keyParams ?? {})) translated[name] = t(key);
  return t(entry.key, translated);
};

/** Diário de bordo: avisos e acontecimentos recentes. */
export const Journal = ({ entries, className = "ledger__journal" }: { readonly entries: readonly JournalEntry[]; readonly className?: string }) => {
  const t = useTranslate();
  if (entries.length === 0) return null;
  return (
    <div className={className} role="status">
      <span className="ledger__journal-title">{t("journal.title")}</span>
      {entries.map((entry, index) => (
        <p key={index}>{translateEntry(t, entry)}</p>
      ))}
    </div>
  );
};
