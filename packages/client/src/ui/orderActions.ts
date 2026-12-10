import { colonyAt, NAVAL_ATTACK, pioneerBlocker, rivalBid, roadTargets, UNIT_INFO, type Colony, type GameState, type Good, type PioneerWork, type Unit } from "@mare/engine";
import type { Dispatch } from "react";
import type { Translate } from "../i18n/i18n.tsx";
import { GOOD_NAME_KEYS, unitNameKey } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";
import { ORDER_HOTKEYS } from "../state/hotkeys.ts";

/** Grupos da folha de ações, na ordem em que aparecem. */
export type ActionGroup = "main" | "move" | "work" | "trade" | "military";

export interface OrderAction {
  readonly key: string;
  readonly label: string;
  readonly group: ActionGroup;
  readonly primary?: boolean;
  readonly disabled?: boolean;
  readonly run: () => void;
  /** Letra do atalho de teclado, se houver. */
  readonly hotkey?: string | undefined;
}

interface OrderContext {
  readonly t: Translate;
  readonly game: GameState;
  readonly selected: Unit | null;
  readonly dispatch: Dispatch<UiAction>;
  readonly canSailToEurope: boolean;
  readonly canFound: boolean;
  readonly colonyHere: Colony | null;
  readonly shipsHere: readonly Unit[];
  readonly isColonist: boolean;
  readonly ownColonyHere: boolean;
  readonly tools: number;
  readonly slots: number;
  readonly rivalColonies: readonly Colony[];
  readonly goodsAboard: readonly Good[];
  readonly canFortify: boolean;
  readonly inPort: boolean;
  readonly cargo: readonly Unit[];
  readonly canUndo: boolean;
  readonly homePort: string;
}

const PIONEER_WORKS: readonly PioneerWork[] = ["road", "plow", "clear"];

/**
 * Todas as ordens possíveis para a unidade selecionada, da mais provável para a menos.
 * As primeiras aparecem no painel; o resto vai para a folha "Mais".
 */
export const orderActions = (c: OrderContext): OrderAction[] => {
  const { t, game, selected, dispatch } = c;
  // Onde está o navio, para distinguir dois navios do mesmo tipo.
  const shipWhere = (ship: Unit): string =>
    ship.route !== null ? t("escort.onRoute") : (colonyAt(game, ship.position)?.name ?? t("escort.atSea"));
  const list: OrderAction[] = [];
  const add = (action: OrderAction): void => {
    list.push({ ...action, hotkey: ORDER_HOTKEYS[action.key] });
  };

  if (c.canSailToEurope) {
    add({ key: "europe", group: "main", primary: true, label: t("action.sailToEurope", { port: c.homePort }), run: () => dispatch({ type: "sailToEurope" }) });
  } else if (selected !== null && UNIT_INFO[selected.kind].domain === "sea" && selected.europe === null && !selected.sailHome) {
    // De qualquer lugar: o navio vai sozinho até o alto-mar e zarpa para casa.
    add({ key: "home", group: "main", primary: true, label: t("action.sailHome", { port: c.homePort }), run: () => dispatch({ type: "sailHome" }) });
  }
  if (c.canFound) add({ key: "found", group: "main", primary: true, label: t("colony.found"), run: () => dispatch({ type: "foundColony" }) });
  const colony = c.colonyHere;
  if (colony !== null && colony.owner === game.currentPlayerId) {
    add({ key: "colony", group: "main", primary: true, label: t("colony.open"), run: () => dispatch({ type: "openColony", colonyId: colony.id }) });
  }
  if (selected !== null && selected.task === null && c.isColonist && c.tools > 0) {
    for (const work of PIONEER_WORKS) {
      if (pioneerBlocker(game, selected, work) !== null) continue;
      add({ key: `work-${work}`, group: "work", label: t(`action.${work}`), run: () => dispatch({ type: "pioneerWork", work }) });
    }
  }
  if (selected !== null && selected.task === null && selected.roadTo === null && c.isColonist) {
    for (const target of roadTargets(game, selected)) {
      add({ key: `roadto-${target.id}`, group: "work", label: t("action.roadTo", { colony: target.name }), run: () => dispatch({ type: "roadRoute", colonyId: target.id }) });
    }
  }
  if (c.canUndo) add({ key: "undo", group: "move", label: t("action.undoMove"), run: () => dispatch({ type: "undoMove" }) });
  if (selected?.destination != null || selected?.roadTo != null) add({ key: "cancel", group: "move", label: t("action.cancelOrder"), run: () => dispatch({ type: "cancelOrder" }) });

  // Navio com gente a bordo não oferece "Explorar": ele vagaria pelo mar com os colonos presos.
  const passengers = selected !== null && game.units.some((u) => u.carriedBy === selected.id);
  if (selected !== null && !passengers && selected.carriedBy === null && selected.work === null && selected.europe === null && !selected.exploring) {
    add({ key: "explore", group: "move", label: t("action.explore"), run: () => dispatch({ type: "explore" }) });
  }
  add({ key: "skip", group: "move", label: t("action.skip"), disabled: selected === null, run: () => dispatch({ type: "skipUnit" }) });
  add({ key: "next", group: "move", label: t("action.next"), run: () => dispatch({ type: "nextUnit" }) });

  if (selected !== null) {
    for (const ship of c.shipsHere) {
      add({
        key: `board-${ship.id}`,
        group: "move",
        label: `${t("action.board")} · ${t(unitNameKey(game.campaign, ship.kind))}`,
        run: () => dispatch({ type: "board", unitId: selected.id, shipId: ship.id })
      });
    }
    if (c.inPort) {
      for (const passenger of c.cargo) {
        add({
          key: `unload-${passenger.id}`,
          group: "move",
          label: `${t("action.unload")} · ${t(unitNameKey(game.campaign, passenger.kind))}`,
          run: () => dispatch({ type: "unload", unitId: passenger.id })
        });
      }
    }
  }

  if (c.isColonist && c.ownColonyHere && c.tools < 100) {
    add({ key: "equip", group: "work", label: t("action.equip"), run: () => dispatch({ type: "equipPioneer" }) });
  }
  if (selected !== null && c.slots > 0 && selected.carriedBy === null) {
    add({
      key: "route",
      group: "trade",
      label: t(selected.route === null ? "action.route" : "action.stopRoute"),
      run: () => dispatch({ type: selected.route === null ? "openRouteEditor" : "stopRoute" })
    });
    for (const rival of c.rivalColonies) {
      for (const good of c.goodsAboard) {
        add({
          key: `sell-${rival.id}-${good}`,
          group: "trade",
          label: t("orders.sellToRivalPrice", {
            good: t(GOOD_NAME_KEYS[good]).toLowerCase(),
            colony: rival.name,
            price: rivalBid(game, rival, good, selected.owner)
          }),
          run: () => dispatch({ type: "sellToRival", colonyId: rival.id, good })
        });
      }
    }
  }
  // Navio de guerra: escoltar outro navio próprio, ou parar a escolta.
  if (selected !== null && NAVAL_ATTACK[selected.kind] !== undefined && selected.europe === null) {
    if (selected.escort !== null) {
      add({ key: "stopEscort", group: "military", label: t("action.stopEscort"), run: () => dispatch({ type: "stopRoute" }) });
    } else {
      const ships = game.units
        .filter((u) => u.owner === selected.owner && u.id !== selected.id && u.europe === null && UNIT_INFO[u.kind].domain === "sea" && NAVAL_ATTACK[u.kind] === undefined)
        .slice(0, 4);
      for (const ship of ships) {
        add({
          key: `escort-${ship.id}`,
          group: "military",
          label: t("action.escort", { ship: t(unitNameKey(game.campaign, ship.kind)), where: shipWhere(ship) }),
          run: () => dispatch({ type: "escort", targetId: ship.id })
        });
      }
    }
  }
  if (selected !== null && c.canFortify) {
    add({
      key: "fortify",
      group: "military",
      label: t(selected.fortified ? "action.unfortify" : "action.fortify"),
      run: () => dispatch({ type: "toggleFortify" })
    });
  }
  return list;
};
