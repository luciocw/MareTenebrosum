interface ScreenTab<T extends string> {
  readonly id: T;
  readonly label: string;
}

interface ScreenTabsProps<T extends string> {
  readonly tabs: readonly ScreenTab<T>[];
  readonly active: T;
  readonly onChange: (tab: T) => void;
}

/**
 * Abas para telas longas no celular. Em telas largas a barra some e todas as
 * seções aparecem lado a lado (o CSS cuida disso pelo atributo data-tab).
 */
export const ScreenTabs = <T extends string>({ tabs, active, onChange }: ScreenTabsProps<T>) => (
  <div className="screen-tabs" role="tablist">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={tab.id === active}
        className={`screen-tabs__tab${tab.id === active ? " screen-tabs__tab--active" : ""}`}
        onClick={() => onChange(tab.id)}
      >
        {tab.label}
      </button>
    ))}
  </div>
);
