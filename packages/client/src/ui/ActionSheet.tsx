import { Hotkey } from "./Hotkey.tsx";
import { useTranslate } from "../i18n/i18n.tsx";
import { useSafeBackdrop } from "./useSafeBackdrop.ts";
import type { MessageKey } from "../i18n/ptBR.ts";
import type { ActionGroup, OrderAction } from "./orderActions.ts";

interface ActionSheetProps {
  readonly title: string;
  readonly actions: readonly OrderAction[];
  readonly onClose: () => void;
}

const GROUPS: readonly { readonly group: ActionGroup; readonly label: MessageKey }[] = [
  { group: "main", label: "actions.main" },
  { group: "move", label: "actions.move" },
  { group: "work", label: "actions.work" },
  { group: "trade", label: "actions.trade" },
  { group: "military", label: "actions.military" }
];

/** Folha de ações que sobe do pé da tela: botões grandes, agrupados, fáceis de tocar. */
export const ActionSheet = ({ title, actions, onClose }: ActionSheetProps) => {
  const t = useTranslate();
  const closeFromBackdrop = useSafeBackdrop(onClose);
  return (
    <div className="sheet-backdrop" role="dialog" aria-label={title} onClick={closeFromBackdrop}>
      <section className="sheet" onClick={(event) => event.stopPropagation()}>
        <span className="sheet__grip" aria-hidden="true" />
        <h2 className="sheet__title">{title}</h2>
        {GROUPS.map(({ group, label }) => {
          const items = actions.filter((action) => action.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="sheet__group">
              <h3 className="sheet__group-title">{t(label)}</h3>
              <div className="sheet__buttons">
                {items.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    className={`ink-button sheet__button${action.primary ? " ink-button--primary" : ""}`}
                    disabled={action.disabled === true}
                    onClick={() => {
                      action.run();
                      onClose();
                    }}
                  >
                    {action.label}
                    <Hotkey letter={action.hotkey} />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <button type="button" className="ink-button sheet__close" onClick={onClose}>
          {t("menu.close")}
        </button>
      </section>
    </div>
  );
};
