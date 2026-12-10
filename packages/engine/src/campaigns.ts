/**
 * Campanhas: cada continente tem época, mapa, povos, elenco de personagens e nações próprios.
 * O motor é o mesmo; só mudam estes parâmetros.
 */
import type { NationId } from "./rules.ts";

export const CAMPAIGNS = ["americas", "vinland", "oceania"] as const;
export type CampaignId = (typeof CAMPAIGNS)[number];

/** Formato da terra: um continente a oeste, ou muitas ilhas. */
export type MapShape = "continent" | "archipelago";
/** Clima de norte a sul: as Américas vão do frio ao equador e de volta; Vinland é fria; a Oceania esfria rumo ao sul. */
export type ClimateBand = "americas" | "north" | "south";

export interface CampaignInfo {
  readonly startYear: number;
  readonly endYear: number;
  /** Nações que o jogador pode escolher. */
  readonly nations: readonly NationId[];
  /** Nações que a IA pode jogar como rivais. */
  readonly rivalPool: readonly NationId[];
  readonly rivalCount: number;
  readonly shape: MapShape;
  readonly climate: ClimateBand;
  /** Turnos por ano: campanhas curtas no calendário têm estações, para dar tempo de crescer. */
  readonly turnsPerYear: number;
  /** Como a campanha chega ao fim: cada época rompe com a metrópole do seu jeito. */
  readonly rupture: CampaignRupture;
}

export interface CampaignRupture {
  /** Multiplica a força que a metrópole manda depois da declaração. */
  readonly royalFactor: number;
  /** Rebeldia (%) para pedir governo próprio sem guerra, por ritmo de partida; null onde esse caminho não existe. */
  readonly petitionAt: { readonly normal: number; readonly fast: number } | null;
}

export const CAMPAIGN_INFO: Readonly<Record<CampaignId, CampaignInfo>> = {
  americas: {
    startYear: 1492,
    endYear: 1800,
    nations: ["portugal", "spain", "england", "france", "netherlands", "venice", "norse"],
    rivalPool: ["portugal", "spain", "england", "france", "netherlands"],
    rivalCount: 2,
    shape: "continent",
    climate: "americas",
    turnsPerYear: 1,
    // A ruptura clássica: declarar e enfrentar a força expedicionária inteira.
    rupture: { royalFactor: 1, petitionAt: null }
  },
  // História alternativa: e se os nórdicos (e os vizinhos que navegavam o Atlântico) tivessem ficado?
  vinland: {
    startYear: 1000,
    endYear: 1250,
    nations: ["norse", "normans", "franks", "bretons", "irish", "saxons", "basques"],
    rivalPool: ["norse", "normans", "franks", "bretons", "irish", "saxons", "basques"],
    rivalCount: 2,
    shape: "continent",
    climate: "north",
    turnsPerYear: 1,
    // No ano 1000 a travessia do Atlântico Norte é longa e perigosa: o rei manda bem menos gente.
    rupture: { royalFactor: 0.6, petitionAt: null }
  },
  oceania: {
    startYear: 1770,
    endYear: 1900,
    nations: ["england", "france", "netherlands", "spain", "portugal", "usa", "russia", "germany"],
    rivalPool: ["england", "france", "netherlands", "spain", "portugal", "usa", "russia", "germany"],
    rivalCount: 2,
    shape: "archipelago",
    climate: "south",
    // 1770–1900 em um turno por ano seriam só 130 turnos: nas simulações, ninguém chegava à independência.
    turnsPerYear: 2,
    // No século XIX, colônias distantes ganharam governo próprio por petição: com muita rebeldia, dá para evitar a guerra.
    rupture: { royalFactor: 1, petitionAt: { normal: 60, fast: 75 } }
  }
};

/** Nomes de colônias próprios da campanha; sem entrada aqui, valem os nomes da nação. */
export const CAMPAIGN_COLONY_NAMES: Readonly<Partial<Record<CampaignId, Partial<Record<NationId, readonly string[]>>>>> = {
  oceania: {
    england: ["Sydney Cove", "Parramatta", "Hobart Town", "Newcastle", "Port Macquarie", "Brisbane Town", "Perth", "Adelaide", "Melbourne", "Russell"],
    france: ["Akaroa", "Port-de-France", "Baie-du-Géographe", "Port-Lapérouse", "Île-Bonaparte", "Port-Bougainville", "Pointe-Baudin", "Cap-d'Entrecasteaux", "Port-Freycinet", "Havre-Dumont"],
    spain: ["Santa Cruz de Ojatira", "Puerto de la Purísima", "Nuestra Señora de Guam", "San Ignacio de Agaña", "Puerto Malaspina", "Bahía de Boenechea", "Villa de Umatac", "Puerto Quirós", "Santa María de Tahití", "San Rafael"],
    portugal: ["Díli", "Lifau", "Ataúro", "Baucau", "Manatuto", "Viqueque", "Lospalos", "Same", "Ainaro", "Oecusse"],
    netherlands: ["Nieuw Zeeland", "Kaap Leeuwin", "Tasmansbaai", "Arnhemsland", "Nieuw Holland", "Dirk Hartogsree", "Zeehaen", "Heemskerck", "Duyfken", "Swaenenrivier"]
  }
};
