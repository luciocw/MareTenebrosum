/**
 * Pendências do turno: o que pede atenção do jogador agora. Tudo é derivado do
 * estado, então cada item some sozinho quando o problema é resolvido.
 */
import { BUILDING_INFO, type BuildingKind, type Good } from "./economy.ts";
import { isDockedInEurope } from "./europe.ts";
import { colonyOutlook } from "./outlook.ts";
import { colonyProduction, foodForecast } from "./production.ts";
import { idlePioneer, unlinkedColonies } from "./roads.ts";
import { UNIT_INFO } from "./rules.ts";
import type { GameState, PlayerId } from "./types.ts";

/** Fome avisada com esta antecedência (em turnos). */
export const FAMINE_WARNING_TURNS = 5;

export type AgendaItem =
  | { readonly kind: "famine"; readonly colonyId: string; readonly turns: number }
  | { readonly kind: "shipInEurope"; readonly unitId: string }
  | { readonly kind: "workshopIdle"; readonly colonyId: string; readonly building: BuildingKind; readonly input: Good }
  | { readonly kind: "constructionStuck"; readonly colonyId: string; readonly tools: number }
  | { readonly kind: "noConstruction"; readonly colonyId: string }
  | { readonly kind: "overflow"; readonly colonyId: string; readonly good: Good; readonly turns: number }
  | { readonly kind: "roadLink"; readonly fromId: string; readonly toId: string; readonly pioneerId: string | null };

const PRIORITY: Readonly<Record<AgendaItem["kind"], number>> = {
  famine: 0,
  shipInEurope: 1,
  workshopIdle: 2,
  constructionStuck: 3,
  overflow: 4,
  noConstruction: 5,
  roadLink: 6
};

/** Pendências do jogador, das mais urgentes às menos; no máximo uma de cada tipo por colônia. */
export const turnAgenda = (state: GameState, owner: PlayerId): AgendaItem[] => {
  const items: AgendaItem[] = [];

  for (const colony of state.colonies) {
    if (colony.owner !== owner) continue;
    const production = colonyProduction(state, colony);

    const food = foodForecast(state, colony);
    if (food.starvesIn !== null && food.starvesIn <= FAMINE_WARNING_TURNS) {
      items.push({ kind: "famine", colonyId: colony.id, turns: food.starvesIn });
    }

    const idle = production.buildings.find((b) => {
      const input = BUILDING_INFO[b.building].input;
      return input !== null && b.workers > 0 && b.produced === 0;
    });
    const idleInput = idle === undefined ? null : BUILDING_INFO[idle.building].input;
    if (idle !== undefined && idleInput !== null) {
      items.push({ kind: "workshopIdle", colonyId: colony.id, building: idle.building, input: idleInput });
    }

    const outlook = colonyOutlook(state, colony);
    if (outlook.construction !== null && outlook.construction.toolsMissing > 0 && outlook.construction.turns === 0) {
      items.push({ kind: "constructionStuck", colonyId: colony.id, tools: outlook.construction.toolsMissing });
    }
    if (colony.construction === null && production.hammers > 0) {
      items.push({ kind: "noConstruction", colonyId: colony.id });
    }

    const soonest = [...outlook.overflow].sort((a, b) => a.turns - b.turns)[0];
    if (soonest !== undefined) items.push({ kind: "overflow", colonyId: colony.id, good: soonest.good, turns: soonest.turns });
  }

  for (const unit of state.units) {
    if (unit.owner === owner && UNIT_INFO[unit.kind].domain === "sea" && isDockedInEurope(unit)) items.push({ kind: "shipInEurope", unitId: unit.id });
  }

  const unlinked = unlinkedColonies(state, owner);
  if (unlinked !== null) {
    items.push({ kind: "roadLink", fromId: unlinked.from.id, toId: unlinked.to.id, pioneerId: idlePioneer(state, owner)?.id ?? null });
  }

  return items.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
};
