import { buildingLevel, findColony, findUnit, turnAgenda, type AgendaItem, type GameState } from "@mare/engine";
import type { Dispatch } from "react";
import { useTranslate, type Translate } from "../i18n/i18n.tsx";
import { buildingNameKey, GOOD_NAME_KEYS, unitNameKey } from "../i18n/names.ts";
import type { UiAction } from "../state/uiReducer.ts";

const colonyName = (game: GameState, colonyId: string): string => findColony(game, colonyId)?.name ?? "";

const itemText = (t: Translate, game: GameState, item: AgendaItem): string => {
  switch (item.kind) {
    case "famine":
      return t("agenda.famine", { colony: colonyName(game, item.colonyId), turns: item.turns });
    case "shipInEurope": {
      const ship = findUnit(game, item.unitId);
      return t("agenda.shipInEurope", { ship: ship === null ? "" : t(unitNameKey(game.campaign, ship.kind)) });
    }
    case "workshopIdle": {
      const colony = findColony(game, item.colonyId);
      const level = colony === null ? 1 : buildingLevel(colony.buildings, item.building);
      return t("agenda.workshopIdle", {
        colony: colonyName(game, item.colonyId),
        building: t(buildingNameKey(item.building, level)),
        good: t(GOOD_NAME_KEYS[item.input]).toLowerCase()
      });
    }
    case "constructionStuck":
      return t("agenda.constructionStuck", { colony: colonyName(game, item.colonyId), tools: item.tools });
    case "noConstruction":
      return t("agenda.noConstruction", { colony: colonyName(game, item.colonyId) });
    case "roadLink":
      return t(item.pioneerId === null ? "agenda.roadLinkEquip" : "agenda.roadLink", {
        from: colonyName(game, item.fromId),
        to: colonyName(game, item.toId)
      });
    case "overflow":
      return t("agenda.overflow", { colony: colonyName(game, item.colonyId), good: t(GOOD_NAME_KEYS[item.good]), turns: item.turns });
  }
};

const itemAction = (game: GameState, item: AgendaItem): UiAction => {
  switch (item.kind) {
    case "roadLink": {
      if (item.pioneerId !== null) return { type: "select", unitId: item.pioneerId, focus: true };
      const from = findColony(game, item.fromId);
      return from === null ? { type: "openColony", colonyId: item.fromId } : { type: "showOnMap", position: from.position };
    }
    case "shipInEurope":
      return { type: "openEurope", shipId: item.unitId };
    case "famine":
      return { type: "openColony", colonyId: item.colonyId, tab: "lands" };
    case "workshopIdle":
      return { type: "openColony", colonyId: item.colonyId, tab: "workshops" };
    case "overflow":
      return { type: "openColony", colonyId: item.colonyId, tab: "storage" };
    case "constructionStuck":
    case "noConstruction":
      return { type: "openColony", colonyId: item.colonyId, tab: "construction" };
  }
};

const itemKey = (item: AgendaItem): string => {
  if (item.kind === "shipInEurope") return `${item.kind}:${item.unitId}`;
  if (item.kind === "roadLink") return `${item.kind}:${item.fromId}:${item.toId}`;
  return `${item.kind}:${item.colonyId}`;
};

/** Pendências do turno: cada linha leva direto ao lugar onde se resolve, e some quando resolvida. */
export const TurnAgenda = ({ game, dispatch }: { readonly game: GameState; readonly dispatch: Dispatch<UiAction> }) => {
  const t = useTranslate();
  const items = turnAgenda(game, game.currentPlayerId);
  if (items.length === 0) return null;
  const urgent = items[0]?.kind === "famine";

  return (
    <details className={`turn-agenda${urgent ? " turn-agenda--urgent" : ""}`}>
      <summary>{t("agenda.summary", { count: items.length })}</summary>
      <ul className="turn-agenda__list">
        {items.map((item) => (
          <li key={itemKey(item)}>
            <button type="button" className={`turn-agenda__item turn-agenda__item--${item.kind}`} onClick={() => dispatch(itemAction(game, item))}>
              {itemText(t, game, item)}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
};
