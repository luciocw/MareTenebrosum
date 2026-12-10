import type { CampaignId } from "./campaigns.ts";
import type { RecruitProfile } from "./immigration.ts";
import type { BuildingKind, BuildingLevels, Good, GoodAmounts } from "./economy.ts";
import type { FatherId } from "./fathers.ts";
import type { Market } from "./market.ts";
import type { TRIBES } from "./natives.ts";

export type TribeId = (typeof TRIBES)[number];
import type { NationId, Terrain, UnitKind } from "./rules.ts";
import type { PendingBattle } from "./battle/types.ts";

export interface Position {
  readonly x: number;
  readonly y: number;
}

export interface GameMap {
  readonly width: number;
  readonly height: number;
  /** Terrenos em ordem de linha: índice = y * width + x. */
  readonly tiles: readonly Terrain[];
}

export type PlayerId = string;

/** Pedido do Rei para subir o imposto, esperando resposta. */
export interface TaxDemand {
  readonly rate: number;
  /** Bem que será boicotado se o jogador recusar. */
  readonly good: Good;
}

export interface Player {
  readonly id: PlayerId;
  /** Candidatos esperando nas docas da Europa. */
  readonly recruitPool: readonly RecruitProfile[];
  /** Cruzes acumuladas para o próximo imigrante gratuito. */
  readonly crosses: number;
  /** Quantos imigrantes gratuitos já vieram (o próximo custa mais cruzes). */
  readonly immigrantsArrived: number;
  /** Potências com quem há embaixada (revela as colônias delas). */
  readonly embassies: readonly PlayerId[];
  /** Pedido de ouro de uma potência rival, aguardando resposta. */
  readonly rivalDemand: { readonly from: PlayerId; readonly gold: number } | null;
  /** Carta de evento esperando a escolha do jogador. */
  readonly pendingEvent: PendingEvent | null;
  /** Turno da última carta de evento (para espaçar as cartas). */
  readonly lastEventTurn: number;
  /** Acontecimentos guardados para o próximo turno deste jogador (modo de dois jogadores). */
  readonly inbox: readonly GameEvent[];
  /** Retrato da nação a cada 5 turnos, para o gráfico de fim de partida. */
  readonly history: readonly HistoryPoint[];
  /** Pedido da Coroa em andamento (ou esperando resposta), ou null. */
  readonly crownRequest: CrownRequest | null;
  /** Turno do último pedido da Coroa (para espaçar os pedidos). */
  readonly lastCrownRequest: number;
  readonly nation: NationId;
  /** Nação controlada pela IA. */
  readonly ai: boolean;
  /** 1 = tile já explorado, 0 = desconhecido. Mesmo índice dos tiles. */
  readonly explored: readonly number[];
  readonly gold: number;
  /** Imposto sobre as vendas na Europa, em %. */
  readonly taxRate: number;
  readonly market: Market;
  /** Bens que a metrópole se recusa a negociar. */
  readonly boycotts: readonly Good[];
  readonly taxDemand: TaxDemand | null;
  /** Ouro bruto vendido desde o início, usado para decidir quando o Rei sobe impostos. */
  readonly tradeVolume: number;
  readonly nextTaxReview: number;
  /** Preço atual para recrutar um colono na Europa. */
  readonly recruitPrice: number;
  /** A Coroa (força expedicionária), que só aparece depois da declaração. */
  readonly crown: boolean;
  /** Personagens no conselho. */
  readonly fathers: readonly FatherId[];
  readonly fatherCandidates: readonly FatherId[];
  readonly chosenFather: FatherId | null;
  /** Sinos acumulados para o próximo personagem. */
  readonly fatherProgress: number;
  readonly independence: "colony" | "declared";
  readonly declaredTurn: number | null;
  /** Soldados reais que ainda vão desembarcar. */
  readonly refRemaining: number;
}

/** Relação entre duas potências europeias. */
export interface Relation {
  readonly a: PlayerId;
  readonly b: PlayerId;
  readonly stance: "peace" | "war";
  /** 0 = cordial, 100 = à beira da guerra. */
  readonly tension: number;
  /** Turno em que a situação atual começou. */
  readonly since: number;
  /** Turno em que assinaram um tratado de fronteira, ou null. */
  readonly treaty: number | null;
}

/** Viagem entre o Novo Mundo e a Europa. */
export interface Voyage {
  readonly status: "outbound" | "docked" | "inbound";
  readonly turnsLeft: number;
  /** Onde o navio reaparece ao voltar ao Novo Mundo. */
  readonly returnTo: Position;
}

/** Onde um colono trabalha dentro da colônia. */
export type Job =
  | { readonly kind: "tile"; readonly position: Position; readonly good: Good }
  | { readonly kind: "building"; readonly building: BuildingKind };

export interface Work {
  readonly colonyId: string;
  readonly job: Job;
}

export interface Unit {
  readonly id: string;
  readonly kind: UnitKind;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly movesLeft: number;
  /** Id do navio que transporta esta unidade, ou null se está em terra. */
  readonly carriedBy: string | null;
  /** Destino de uma ordem de movimento em andamento, ou null. */
  readonly destination: Position | null;
  /** Trabalho numa colônia, ou null se está livre no mapa. */
  readonly work: Work | null;
  /** Viagem ou estadia na Europa, ou null se está no Novo Mundo. */
  readonly europe: Voyage | null;
  /** Bens no porão (só navios). */
  readonly goods: GoodAmounts;
  /** Ofício aprendido: o colono produz o dobro deste bem. */
  readonly skill: Good | null;
  /** Fortificada: guarda a posição, defende melhor e não pede ordens a cada turno. */
  readonly fortified: boolean;
  /** Trabalho de pioneiro em andamento no tile onde está. */
  readonly task: PioneerTask | null;
  /** Livre, servo contratado ou condenado: os dois últimos rendem menos nas oficinas. */
  readonly origin: UnitOrigin;
  /** Rota automática (navios e carroças), ou null. */
  readonly route: Route | null;
  /** Navio a caminho do alto-mar para zarpar sozinho rumo ao porto de origem. */
  readonly sailHome: boolean;
  /** Explorando sozinha: segue para a borda do desconhecido a cada turno. */
  readonly exploring: boolean;
  /** Pioneiro abrindo estrada casa por casa até este ponto, ou null. */
  readonly roadTo: Position | null;
  /** Turnos restantes no estaleiro (navio avariado em combate). */
  readonly repair: number;
  /** Navio de guerra acompanhando outro navio próprio (id do escoltado), ou null. */
  readonly escort: string | null;
  /** Prática no ofício atual: turnos seguidos colhendo o mesmo bem. */
  readonly practice: Practice | null;
  /** Turnos de serviço cumpridos (condenados e servos ganham a liberdade com o tempo). */
  readonly service: number;
  /** Veterano: destacou-se numa batalha e acerta mais. */
  readonly veteran: boolean;
}

export interface Practice {
  readonly good: Good;
  readonly turns: number;
}

/** Uma parada da rota: uma colônia (pelo id) ou a Europa, e o que carregar ali. */
export interface RouteStop {
  readonly target: string | "europe";
  readonly load: readonly Good[];
}

export interface Route {
  readonly stops: readonly RouteStop[];
  /** Índice da próxima parada. */
  readonly next: number;
}

/** Pedido curto do Rei: o que ele quer, até quando, e o progresso. */
export interface CrownRequest {
  readonly kind: "ship" | "found" | "grow" | "explore";
  /** Bem a enviar (só no pedido "ship"). */
  readonly good: Good | null;
  /** Quanto falta alcançar: carga, colônias novas, colonos ou casas descobertas. */
  readonly target: number;
  /** Ponto de partida (colônias, colonos ou casas no momento do pedido). */
  readonly baseline: number;
  /** Progresso no pedido "ship" (carga vendida na metrópole). */
  readonly progress: number;
  /** Último turno para cumprir. */
  readonly due: number;
  /** Recompensa: ouro, ou pontos de imposto a menos. */
  readonly rewardGold: number;
  readonly rewardTax: number;
  /** O jogador já respondeu à carta. */
  readonly accepted: boolean;
}

export interface HistoryPoint {
  readonly turn: number;
  readonly population: number;
  readonly colonies: number;
  readonly gold: number;
}

/** Cartas de evento: situações com escolhas. */
export type EventCardId = "storm" | "harvest" | "fever" | "deserter" | "merchant" | "chapel" | "nativeGifts" | "silver";

export interface PendingEvent {
  readonly card: EventCardId;
  /** Colônia, unidade e outra parte (rival ou aldeia) envolvidas, conforme a carta. */
  readonly colonyId: string | null;
  readonly unitId: string | null;
  readonly otherId: string | null;
}

export type UnitOrigin = "free" | "servant" | "convict" | "convert";

export type PioneerWork = "road" | "plow" | "clear";

export interface PioneerTask {
  readonly kind: PioneerWork;
  readonly turnsLeft: number;
}

/** Aldeia ou cidade nativa. */
/** Uma aldeia destruída: de que povo, por quem e quando. */
export interface RazedVillage {
  readonly tribe: TribeId;
  readonly by: PlayerId;
  readonly year: number;
}

export interface Settlement {
  readonly id: string;
  readonly tribe: TribeId;
  readonly position: Position;
  /** 0 = hostil, 100 = amigável. */
  readonly attitude: number;
  /** Já ensinou seu ofício (só ensina uma vez). */
  readonly taught: boolean;
  /** Um batedor já falou com o chefe. */
  readonly visited: boolean;
  /** Quanto a aldeia já comprou recentemente (paga menos quando saturada). */
  readonly saturation: number;
  /** Quanto tem para vender. */
  readonly stock: number;
  /** Potência com missão na aldeia (gera convertidos), ou null. */
  readonly mission: PlayerId | null;
  /** Potências que compraram terras desta aldeia: colônias delas por perto não irritam. */
  readonly landGranted: readonly PlayerId[];
  /** Turno do último tributo cobrado (aldeias não pagam duas vezes seguidas). */
  readonly lastTribute: number;
  /** Potência aliada da aldeia, ou null. */
  readonly ally: PlayerId | null;
  /** Turno em que a aliada espera o próximo presente. */
  readonly allyDue: number;
}

/** O que uma colônia pode construir com martelos. */
export type ConstructionTarget = BuildingKind | "wagon" | "artillery";

export interface Colony {
  readonly id: string;
  readonly name: string;
  readonly owner: PlayerId;
  readonly position: Position;
  readonly buildings: BuildingLevels;
  readonly storage: GoodAmounts;
  /** Prédio em construção, ou null. */
  /** Obra em andamento: um prédio ou uma carroça. */
  readonly construction: ConstructionTarget | null;
  readonly hammers: number;
  /** Sinos da liberdade acumulados: definem quantos colonos são rebeldes. */
  readonly liberty: number;
  /** Turnos de aula acumulados na escola. */
  readonly lessons: number;
  /** A colônia ficou sem os bens manufaturados que pede (D3). */
  readonly wanting: boolean;
  /** Os colonos pegaram em armas numa batalha: a colônia perde a produção do próximo fim de turno. */
  readonly mustered: boolean;
}

/** Acontecimentos do último fim de turno, para o diário de bordo. */
export type GameEvent =
  | { readonly kind: "colonyFounded"; readonly colonyId: string }
  | { readonly kind: "colonyGrew"; readonly colonyId: string; readonly unitId: string }
  | { readonly kind: "colonistStarved"; readonly colonyId: string }
  | { readonly kind: "colonyWants"; readonly colonyId: string; readonly demand: number }
  | { readonly kind: "colonyContent"; readonly colonyId: string }
  | { readonly kind: "weather"; readonly weather: "harshWinter" | "storms" }
  | { readonly kind: "buildingCompleted"; readonly colonyId: string; readonly building: BuildingKind; readonly level: number }
  | { readonly kind: "explorationDone"; readonly unitId: string }
  | { readonly kind: "roadRouteDone"; readonly unitId: string }
  | { readonly kind: "roadRouteStopped"; readonly unitId: string; readonly reason: "no-tools" | "no-path" }
  | { readonly kind: "rivalDemand"; readonly from: PlayerId; readonly gold: number }
  | { readonly kind: "convertJoined"; readonly playerId: PlayerId; readonly settlementId: string; readonly unitId: string }
  | { readonly kind: "immigrantArrived"; readonly playerId: PlayerId; readonly profile: RecruitProfile }
  | { readonly kind: "improvementDone"; readonly unitId: string; readonly work: PioneerWork; readonly lumber: number }
  | { readonly kind: "skillLearned"; readonly unitId: string; readonly good: Good }
  | { readonly kind: "promoted"; readonly unitId: string; readonly origin: UnitOrigin }
  | { readonly kind: "unitBuilt"; readonly colonyId: string; readonly unit: UnitKind }
  | { readonly kind: "constructionNeedsTools"; readonly colonyId: string; readonly building: ConstructionTarget; readonly tools: number }
  | { readonly kind: "goodsSpoiled"; readonly colonyId: string; readonly good: Good; readonly amount: number }
  | { readonly kind: "shipReachedEurope"; readonly unitId: string }
  | { readonly kind: "shipReachedNewWorld"; readonly unitId: string }
  | {
      readonly kind: "colonyRaided";
      readonly colonyId: string;
      readonly settlementId: string;
      readonly good: Good | null;
      readonly amount: number;
    }
  | { readonly kind: "raidRepelled"; readonly colonyId: string; readonly settlementId: string }
  | { readonly kind: "allyRaid"; readonly settlementId: string; readonly colonyId: string; readonly good: Good | null; readonly amount: number }
  | { readonly kind: "allyGiftDue"; readonly settlementId: string }
  | { readonly kind: "crownRequestDone"; readonly playerId: PlayerId; readonly gold: number; readonly tax: number }
  | { readonly kind: "crownRequestFailed"; readonly playerId: PlayerId; readonly tax: number }
  | {
      readonly kind: "rumorExplored";
      readonly owner: PlayerId;
      readonly outcome: "nothing" | "gold" | "ruins" | "colonist" | "map" | "ambush" | "ambushRepelled";
      readonly amount: number;
    }
  | { readonly kind: "taught"; readonly colonyId: string; readonly unitId: string; readonly change: "skill" | "freed" | "pardoned"; readonly good: Good | null }
  | { readonly kind: "allianceEnded"; readonly settlementId: string }
  | { readonly kind: "peopleStance"; readonly tribe: TribeId; readonly stance: "confederation" | "watchful" | "pact" }
  | { readonly kind: "villageFounded"; readonly tribe: TribeId; readonly settlementId: string }
  | { readonly kind: "warDeclared"; readonly by: PlayerId; readonly against: PlayerId }
  | { readonly kind: "peaceSigned"; readonly with: PlayerId }
  | { readonly kind: "fatherJoined"; readonly father: FatherId }
  | { readonly kind: "royalLanding"; readonly count: number }
  | { readonly kind: "battleLooming"; readonly attacker: PlayerId; readonly defender: PlayerId; readonly colonyId: string }
  | {
      readonly kind: "navalBattle";
      readonly attacker: PlayerId;
      readonly defender: PlayerId;
      readonly attackerWon: boolean;
      readonly sunk: boolean;
      readonly plunder: number;
      readonly privateer: boolean;
      readonly exposed: boolean;
    }
  | {
      readonly kind: "attacked";
      readonly attacker: PlayerId;
      readonly defender: PlayerId;
      readonly attackerWon: boolean;
      readonly colonyId: string | null;
      readonly captured: boolean;
    };

export interface GameState {
  readonly version: 33;
  /** Continente e época da partida. */
  readonly campaign: CampaignId;
  /** Tiles com estrada (índices do mapa). */
  readonly roads: readonly number[];
  /** Tiles arados (índices do mapa). */
  readonly plowed: readonly number[];
  readonly seed: number;
  readonly turn: number;
  readonly year: number;
  readonly map: GameMap;
  readonly players: readonly Player[];
  readonly currentPlayerId: PlayerId;
  readonly units: readonly Unit[];
  readonly nextUnitId: number;
  readonly colonies: readonly Colony[];
  readonly nextColonyId: number;
  readonly settlements: readonly Settlement[];
  /** Aldeias destruídas ao longo da partida: a crônica final conta o destino de cada povo. */
  readonly razed: readonly RazedVillage[];
  readonly diplomacy: readonly Relation[];
  /** Fim da partida: independência conquistada, derrota ou tempo esgotado. */
  /** "autonomy": paz negociada na guerra de independência (vitória parcial). */
  readonly outcome: "won" | "lost" | "autonomy" | "timeUp" | null;
  /** Eventos do último fim de turno. */
  readonly reports: readonly GameEvent[];
  /** Casas com rumores ainda não explorados. */
  readonly rumors: readonly Position[];
  /** Partida completa ou expedição curta (com o dia do desafio, se for o desafio diário). */
  readonly mode: GameMode;
  readonly pace: GamePace;
  /** Ataques a colônias de jogadores humanos esperando a defesa ser posicionada. */
  readonly pendingBattles: readonly PendingBattle[];
}

/** Ritmo da partida: o rápido cresce, constrói e acontece mais depressa. */
export type GamePace = "normal" | "fast";

export type GameMode = { readonly kind: "campaign" } | { readonly kind: "expedition"; readonly turns: number; readonly daily: string | null };
