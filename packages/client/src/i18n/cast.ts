import type { CampaignId, NationId } from "@mare/engine";
import type { MessageKey } from "./ptBR.ts";

/**
 * Elenco fixo: o piloto que narra cada campanha, o soberano de cada nação e o governador
 * que comanda as colônias rivais. Todos os nomes são inventados para o jogo.
 */
export const PILOT_KEYS: Readonly<Record<CampaignId, MessageKey>> = {
  americas: "cast.pilot.americas",
  vinland: "cast.pilot.vinland",
  oceania: "cast.pilot.oceania"
};

export const RULER_KEYS: Readonly<Record<NationId, MessageKey>> = {
  portugal: "cast.ruler.portugal",
  spain: "cast.ruler.spain",
  england: "cast.ruler.england",
  france: "cast.ruler.france",
  netherlands: "cast.ruler.netherlands",
  venice: "cast.ruler.venice",
  norse: "cast.ruler.norse",
  normans: "cast.ruler.normans",
  franks: "cast.ruler.franks",
  bretons: "cast.ruler.bretons",
  irish: "cast.ruler.irish",
  saxons: "cast.ruler.saxons",
  basques: "cast.ruler.basques",
  usa: "cast.ruler.usa",
  russia: "cast.ruler.russia",
  germany: "cast.ruler.germany"
};

export const GOVERNOR_KEYS: Readonly<Record<NationId, MessageKey>> = {
  portugal: "cast.governor.portugal",
  spain: "cast.governor.spain",
  england: "cast.governor.england",
  france: "cast.governor.france",
  netherlands: "cast.governor.netherlands",
  venice: "cast.governor.venice",
  norse: "cast.governor.norse",
  normans: "cast.governor.normans",
  franks: "cast.governor.franks",
  bretons: "cast.governor.bretons",
  irish: "cast.governor.irish",
  saxons: "cast.governor.saxons",
  basques: "cast.governor.basques",
  usa: "cast.governor.usa",
  russia: "cast.governor.russia",
  germany: "cast.governor.germany"
};
