import { TOOLS_PER_JOB, type PeopleStance, type EventCardId, type RecruitProfile, type CampaignId, type AttitudeLevel, type BuildingKind, type BuildingOutput, type FatherId, type Good, type NationId, type Terrain, type TribeId, type Unit, type UnitKind } from "@mare/engine";
import type { MessageKey } from "./ptBR.ts";

/** Chaves de tradução dos nomes do jogo, tipadas para não haver chave inexistente. */

export const GOOD_NAME_KEYS: Readonly<Record<BuildingOutput, MessageKey>> = {
  food: "good.food",
  sugar: "good.sugar",
  tobacco: "good.tobacco",
  cotton: "good.cotton",
  furs: "good.furs",
  lumber: "good.lumber",
  ore: "good.ore",
  rum: "good.rum",
  cigars: "good.cigars",
  cloth: "good.cloth",
  coats: "good.coats",
  tools: "good.tools",
  muskets: "good.muskets",
  hammers: "good.hammers",
  bells: "good.bells",
  crosses: "good.crosses"
};

/** Nome de cada prédio por nível (índice = nível − 1). */
const BUILDING_NAME_KEYS: Readonly<Record<BuildingKind, readonly MessageKey[]>> = {
  townHall: ["building.townHall.1"],
  carpenter: ["building.carpenter.1", "building.carpenter.2"],
  blacksmith: ["building.blacksmith.1", "building.blacksmith.2"],
  armory: ["building.armory.1", "building.armory.2"],
  distillery: ["building.distillery.1", "building.distillery.2"],
  tobacconist: ["building.tobacconist.1", "building.tobacconist.2"],
  weaver: ["building.weaver.1", "building.weaver.2"],
  furTrader: ["building.furTrader.1", "building.furTrader.2"],
  docks: ["building.docks.1"],
  warehouse: ["building.warehouse.1", "building.warehouse.2"],
  stockade: ["building.stockade.1"],
  printingPress: ["building.printingPress.1"],
  church: ["building.church.1", "building.church.2"],
  schoolhouse: ["building.schoolhouse.1"]
};

export const buildingNameKey = (kind: BuildingKind, level: number): MessageKey => {
  const keys = BUILDING_NAME_KEYS[kind];
  return keys[Math.max(0, Math.min(keys.length - 1, level - 1))] ?? "building.townHall.1";
};

export const UNIT_NAME_KEYS: Readonly<Record<UnitKind, MessageKey>> = {
  colonist: "unit.colonist",
  soldier: "unit.soldier",
  scout: "unit.scout",
  caravel: "unit.caravel",
  wagon: "unit.wagon",
  frigate: "unit.frigate",
  privateer: "unit.privateer",
  artillery: "unit.artillery",
  missionary: "unit.missionary"
};

/** O navio muda de nome conforme a época: knörr dos nórdicos, caravela, brigue do século XIX. */
const SHIP_NAME_KEYS: Readonly<Record<CampaignId, MessageKey>> = {
  americas: "unit.caravel",
  vinland: "unit.knorr",
  oceania: "unit.brig"
};

export const unitNameKey = (campaign: CampaignId, kind: UnitKind): MessageKey => {
  if (kind === "caravel") return SHIP_NAME_KEYS[campaign];
  // Em Vinland o navio de guerra é o drakkar, e quem leva a fé é o monge.
  if (kind === "frigate" && campaign === "vinland") return "unit.drakkar";
  if (kind === "missionary" && campaign === "vinland") return "unit.monk";
  return UNIT_NAME_KEYS[kind];
};

/**
 * Nome de uma unidade como o jogador a reconhece: o ofício do especialista, a origem
 * (servo, condenado, convertido), o pioneiro que carrega ferramentas ou só o tipo.
 */
export const unitTitleKey = (campaign: CampaignId, unit: Pick<Unit, "kind" | "skill" | "origin" | "goods">): MessageKey => {
  if (unit.kind !== "colonist") return unitNameKey(campaign, unit.kind);
  if (unit.skill !== null) return SKILL_KEYS[unit.skill];
  if (unit.origin === "servant") return "title.servant";
  if (unit.origin === "convict") return "title.convict";
  if (unit.origin === "convert") return "title.convert";
  if ((unit.goods.tools ?? 0) >= TOOLS_PER_JOB) return "title.pioneer";
  return unitNameKey(campaign, unit.kind);
};

export const TERRAIN_NAME_KEYS: Readonly<Record<Terrain, MessageKey>> = {
  ocean: "terrain.ocean",
  shallows: "terrain.shallows",
  plains: "terrain.plains",
  grassland: "terrain.grassland",
  forest: "terrain.forest",
  hills: "terrain.hills",
  mountains: "terrain.mountains",
  marsh: "terrain.marsh",
  desert: "terrain.desert",
  tundra: "terrain.tundra"
};

export const EUROPE_PORT_KEYS: Readonly<Record<NationId, MessageKey>> = {
  portugal: "europe.port.portugal",
  spain: "europe.port.spain",
  england: "europe.port.england",
  france: "europe.port.france",
  netherlands: "europe.port.netherlands",
  venice: "europe.port.venice",
  norse: "europe.port.norse",
  normans: "europe.port.normans",
  franks: "europe.port.franks",
  bretons: "europe.port.bretons",
  irish: "europe.port.irish",
  saxons: "europe.port.saxons",
  basques: "europe.port.basques",
  usa: "europe.port.usa",
  russia: "europe.port.russia",
  germany: "europe.port.germany"
};

export const TRIBE_NAME_KEYS: Readonly<Record<TribeId, MessageKey>> = {
  tupi: "tribe.tupi",
  guarani: "tribe.guarani",
  aztec: "tribe.aztec",
  inca: "tribe.inca",
  iroquois: "tribe.iroquois",
  sioux: "tribe.sioux",
  beothuk: "tribe.beothuk",
  mikmaq: "tribe.mikmaq",
  innu: "tribe.innu",
  maori: "tribe.maori",
  aboriginal: "tribe.aboriginal",
  tahitian: "tribe.tahitian"
};

export const ATTITUDE_KEYS: Readonly<Record<AttitudeLevel, MessageKey>> = {
  friendly: "attitude.friendly",
  wary: "attitude.wary",
  tense: "attitude.tense",
  hostile: "attitude.hostile"
};

export const SKILL_KEYS: Readonly<Record<Good, MessageKey>> = {
  food: "skill.food",
  sugar: "skill.sugar",
  tobacco: "skill.tobacco",
  cotton: "skill.cotton",
  furs: "skill.furs",
  lumber: "skill.lumber",
  ore: "skill.ore",
  rum: "skill.rum",
  cigars: "skill.cigars",
  cloth: "skill.cloth",
  coats: "skill.coats",
  tools: "skill.tools",
  muskets: "skill.muskets"
};

export const NATION_NAME_KEYS: Readonly<Record<NationId, MessageKey>> = {
  portugal: "nation.portugal",
  spain: "nation.spain",
  england: "nation.england",
  france: "nation.france",
  netherlands: "nation.netherlands",
  venice: "nation.venice",
  norse: "nation.norse",
  normans: "nation.normans",
  franks: "nation.franks",
  bretons: "nation.bretons",
  irish: "nation.irish",
  saxons: "nation.saxons",
  basques: "nation.basques",
  usa: "nation.usa",
  russia: "nation.russia",
  germany: "nation.germany"
};

export const FATHER_KEYS: Readonly<Record<FatherId, { readonly name: MessageKey; readonly bonus: MessageKey }>> = {
  anchieta: { name: "father.anchieta", bonus: "father.anchieta.bonus" },
  fernaoDias: { name: "father.fernaoDias", bonus: "father.fernaoDias.bonus" },
  gusmao: { name: "father.gusmao", bonus: "father.gusmao.bonus" },
  tiradentes: { name: "father.tiradentes", bonus: "father.tiradentes.bonus" },
  franklin: { name: "father.franklin", bonus: "father.franklin.bonus" },
  paine: { name: "father.paine", bonus: "father.paine.bonus" },
  pocahontas: { name: "father.pocahontas", bonus: "father.pocahontas.bonus" },
  bolivar: { name: "father.bolivar", bonus: "father.bolivar.bonus" },
  nassau: { name: "father.nassau", bonus: "father.nassau.bonus" },
  revere: { name: "father.revere", bonus: "father.revere.bonus" },
  hudson: { name: "father.hudson", bonus: "father.hudson.bonus" },
  deSoto: { name: "father.deSoto", bonus: "father.deSoto.bonus" },
  leif: { name: "father.leif", bonus: "father.leif.bonus" },
  freydis: { name: "father.freydis", bonus: "father.freydis.bonus" },
  karlsefni: { name: "father.karlsefni", bonus: "father.karlsefni.bonus" },
  gudrid: { name: "father.gudrid", bonus: "father.gudrid.bonus" },
  bjarni: { name: "father.bjarni", bonus: "father.bjarni.bonus" },
  snorri: { name: "father.snorri", bonus: "father.snorri.bonus" },
  erik: { name: "father.erik", bonus: "father.erik.bonus" },
  thorvald: { name: "father.thorvald", bonus: "father.thorvald.bonus" },
  aud: { name: "father.aud", bonus: "father.aud.bonus" },
  cook: { name: "father.cook", bonus: "father.cook.bonus" },
  tupaia: { name: "father.tupaia", bonus: "father.tupaia.bonus" },
  bennelong: { name: "father.bennelong", bonus: "father.bennelong.bonus" },
  macquarie: { name: "father.macquarie", bonus: "father.macquarie.bonus" },
  laperouse: { name: "father.laperouse", bonus: "father.laperouse.bonus" },
  chisholm: { name: "father.chisholm", bonus: "father.chisholm.bonus" },
  parkes: { name: "father.parkes", bonus: "father.parkes.bonus" },
  lalor: { name: "father.lalor", bonus: "father.lalor.bonus" },
  wakefield: { name: "father.wakefield", bonus: "father.wakefield.bonus" },
  flinders: { name: "father.flinders", bonus: "father.flinders.bonus" }
};

export const CAMPAIGN_KEYS: Readonly<Record<CampaignId, { readonly name: MessageKey; readonly era: MessageKey; readonly text: MessageKey }>> = {
  americas: { name: "campaign.americas", era: "campaign.americas.era", text: "campaign.americas.text" },
  vinland: { name: "campaign.vinland", era: "campaign.vinland.era", text: "campaign.vinland.text" },
  oceania: { name: "campaign.oceania", era: "campaign.oceania.era", text: "campaign.oceania.text" }
};

export const RECRUIT_KEYS: Readonly<Record<RecruitProfile, { readonly name: MessageKey; readonly note: MessageKey }>> = {
  colonist: { name: "recruit.colonist", note: "recruit.colonist.note" },
  servant: { name: "recruit.servant", note: "recruit.servant.note" },
  convict: { name: "recruit.convict", note: "recruit.convict.note" },
  farmer: { name: "recruit.farmer", note: "recruit.farmer.note" },
  fisherman: { name: "recruit.fisherman", note: "recruit.fisherman.note" },
  lumberjack: { name: "recruit.lumberjack", note: "recruit.lumberjack.note" },
  miner: { name: "recruit.miner", note: "recruit.miner.note" },
  trapper: { name: "recruit.trapper", note: "recruit.trapper.note" },
  tobaccoPlanter: { name: "recruit.tobaccoPlanter", note: "recruit.tobaccoPlanter.note" },
  cottonPlanter: { name: "recruit.cottonPlanter", note: "recruit.cottonPlanter.note" },
  sugarPlanter: { name: "recruit.sugarPlanter", note: "recruit.sugarPlanter.note" },
  pioneer: { name: "recruit.pioneer", note: "recruit.pioneer.note" },
  distiller: { name: "recruit.distiller", note: "recruit.distiller.note" },
  tobacconist: { name: "recruit.tobacconist", note: "recruit.tobacconist.note" },
  weaver: { name: "recruit.weaver", note: "recruit.weaver.note" },
  furTrader: { name: "recruit.furTrader", note: "recruit.furTrader.note" },
  blacksmith: { name: "recruit.blacksmith", note: "recruit.blacksmith.note" },
  gunsmith: { name: "recruit.gunsmith", note: "recruit.gunsmith.note" },
  missionary: { name: "recruit.missionary", note: "recruit.missionary.note" }
};

interface EventKeys {
  readonly title: MessageKey;
  readonly body: MessageKey;
  readonly choices: readonly MessageKey[];
  /** Por escolha: o texto do resultado e, quando há risco, o do azar. */
  readonly results: readonly (readonly [MessageKey, MessageKey | null])[];
}

export const EVENT_KEYS: Readonly<Record<EventCardId, EventKeys>> = {
  storm: {
    title: "event.storm.title",
    body: "event.storm.body",
    choices: ["event.storm.choice0", "event.storm.choice1"],
    results: [
      ["event.storm.result0", null],
      ["event.storm.result1", "event.storm.result1.bad"]
    ]
  },
  harvest: {
    title: "event.harvest.title",
    body: "event.harvest.body",
    choices: ["event.harvest.choice0", "event.harvest.choice1"],
    results: [
      ["event.harvest.result0", null],
      ["event.harvest.result1", null]
    ]
  },
  fever: {
    title: "event.fever.title",
    body: "event.fever.body",
    choices: ["event.fever.choice0", "event.fever.choice1"],
    results: [
      ["event.fever.result0", null],
      ["event.fever.result1", "event.fever.result1.bad"]
    ]
  },
  deserter: {
    title: "event.deserter.title",
    body: "event.deserter.body",
    choices: ["event.deserter.choice0", "event.deserter.choice1", "event.deserter.choice2"],
    results: [
      ["event.deserter.result0", null],
      ["event.deserter.result1", null],
      ["event.deserter.result2", null]
    ]
  },
  merchant: {
    title: "event.merchant.title",
    body: "event.merchant.body",
    choices: ["event.merchant.choice0", "event.merchant.choice1"],
    results: [
      ["event.merchant.result0", "event.merchant.result0.bad"],
      ["event.merchant.result1", null]
    ]
  },
  chapel: {
    title: "event.chapel.title",
    body: "event.chapel.body",
    choices: ["event.chapel.choice0", "event.chapel.choice1"],
    results: [
      ["event.chapel.result0", null],
      ["event.chapel.result1", null]
    ]
  },
  nativeGifts: {
    title: "event.nativeGifts.title",
    body: "event.nativeGifts.body",
    choices: ["event.nativeGifts.choice0", "event.nativeGifts.choice1"],
    results: [
      ["event.nativeGifts.result0", null],
      ["event.nativeGifts.result1", null]
    ]
  },
  silver: {
    title: "event.silver.title",
    body: "event.silver.body",
    choices: ["event.silver.choice0", "event.silver.choice1"],
    results: [
      ["event.silver.result0", null],
      ["event.silver.result1", null]
    ]
  }
};

/** Textos da ruptura próprios de cada campanha: cada época rompe com a metrópole do seu jeito. */
export const RUPTURE_KEYS: Readonly<
  Record<CampaignId, { readonly declare: MessageKey; readonly note: MessageKey; readonly wonTitle: MessageKey; readonly wonBody: MessageKey; readonly autonomyTitle: MessageKey; readonly autonomyBody: MessageKey }>
> = {
  americas: {
    declare: "council.declare",
    note: "rupture.americas.note",
    wonTitle: "outcome.won.title",
    wonBody: "outcome.won.body",
    autonomyTitle: "outcome.autonomy.title",
    autonomyBody: "outcome.autonomy.body"
  },
  vinland: {
    declare: "rupture.vinland.declare",
    note: "rupture.vinland.note",
    wonTitle: "rupture.vinland.wonTitle",
    wonBody: "rupture.vinland.wonBody",
    autonomyTitle: "outcome.autonomy.title",
    autonomyBody: "outcome.autonomy.body"
  },
  oceania: {
    declare: "council.declare",
    note: "rupture.oceania.note",
    wonTitle: "rupture.oceania.wonTitle",
    wonBody: "rupture.oceania.wonBody",
    autonomyTitle: "rupture.oceania.autonomyTitle",
    autonomyBody: "rupture.oceania.autonomyBody"
  }
};

/** Postura de um povo inteiro diante das colônias. */
export const STANCE_KEYS: Readonly<Record<PeopleStance, MessageKey>> = {
  confederation: "people.confederation",
  watchful: "people.watchful",
  pact: "people.pact"
};

/** Explicação de cada postura, em uma frase. */
export const STANCE_TEXT_KEYS: Readonly<Record<PeopleStance, MessageKey>> = {
  confederation: "people.confederation.text",
  watchful: "people.watchful.text",
  pact: "people.pact.text"
};
