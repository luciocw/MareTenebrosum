import { BASE_STORAGE, BUILDING_INFO, type BuildingKind } from "@mare/engine";
import type { Translate } from "../i18n/i18n.tsx";
import { GOOD_NAME_KEYS } from "../i18n/names.ts";

/** O que o prédio, no nível que vai ser construído, faz pela colônia: aparece antes de construir. */
export const buildingBenefit = (t: Translate, kind: BuildingKind, level: number): string => {
  const info = BUILDING_INFO[kind];
  const per = info.perWorker[level - 1] ?? 0;
  switch (kind) {
    case "docks":
      return t("benefit.docks");
    case "warehouse":
      return t("benefit.warehouse", { capacity: BASE_STORAGE * (1 + level) });
    case "stockade":
      return t("benefit.stockade");
    case "printingPress":
      return t("benefit.printingPress");
    case "schoolhouse":
      return t("benefit.schoolhouse");
    case "church":
      return t("benefit.church", { per });
    case "townHall":
      return t("benefit.townHall", { per });
    case "carpenter":
      return t("benefit.carpenter", { per });
    case "armory":
      return t("benefit.armory", { per });
    default:
      if (info.input === null || info.output === null) return "";
      return t("benefit.workshop", {
        per,
        input: t(GOOD_NAME_KEYS[info.input]).toLowerCase(),
        output: t(GOOD_NAME_KEYS[info.output]).toLowerCase()
      });
  }
};
