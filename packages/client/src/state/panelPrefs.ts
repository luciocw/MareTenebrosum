/**
 * Preferência do painel de ordens: aberto ou recolhido.
 * Fica guardada no aparelho, fora do save, e vale para todas as partidas.
 */
const PANEL_KEY = "mare-tenebrosum:orders-panel";

export const loadPanelCollapsed = (): boolean => {
  try {
    return window.localStorage.getItem(PANEL_KEY) === "collapsed";
  } catch {
    return false;
  }
};

export const savePanelCollapsed = (collapsed: boolean): void => {
  try {
    window.localStorage.setItem(PANEL_KEY, collapsed ? "collapsed" : "open");
  } catch {
    // Sem armazenamento: o painel volta aberto na próxima sessão.
  }
};
