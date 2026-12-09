/**
 * Tipos da batalha de colônia: o campo, quem luta, como estão posicionados
 * e o que aconteceu. Tudo é serializável em JSON (a batalha pendente vai no save).
 */
import type { PlayerId, Position } from "../types.ts";

/** Campo em pé, pensado para o celular. */
export const FIELD_WIDTH = 7;
export const FIELD_HEIGHT = 11;

/** A simulação avança 10 passos por segundo. */
export const TICKS_PER_SECOND = 10;
/** Depois de 90 segundos o atacante desiste. */
export const MAX_TICKS = 90 * TICKS_PER_SECOND;
/** Tempo que um atacante precisa ficar no centro para tomar a colônia. */
export const HOLD_TICKS = 3 * TICKS_PER_SECOND;
/** A emboscada dos aliados chega depois de 20 segundos. */
export const AMBUSH_DELAY = 20 * TICKS_PER_SECOND;
/** Quem luta de perto na defesa sai ao encontro de atacantes a até tantas casas. */
export const SORTIE_RANGE = 3;
/** Guerreiros aliados na emboscada. */
export const AMBUSH_WARRIORS = 2;
/** Salva: recarga longa e mira melhor. */
export const VOLLEY_COOLDOWN = 30 * TICKS_PER_SECOND;
export const VOLLEY_ACCURACY = 15;
/** Milícia: os colonos lutam por 20 segundos, uma vez por batalha. */
export const MILITIA_TICKS = 20 * TICKS_PER_SECOND;
/** Carga: as tropas do ataque correm por 5 segundos. */
export const CHARGE_TICKS = 5 * TICKS_PER_SECOND;
export const CHARGE_COOLDOWN = 25 * TICKS_PER_SECOND;
/** Intervalo entre as ondas de ataque. */
export const WAVE_GAP = 8 * TICKS_PER_SECOND;
/** Linha da paliçada (as linhas abaixo dela são a vila). */
export const WALL_ROW = 7;
/** Primeira linha da vila. */
export const TOWN_ROW = 8;
/** Ataques a colônias com pelo menos isto de unidades (atacantes + defensores de pé) viram batalha. */
export const BATTLE_MIN_UNITS = 3;
/** No máximo uns 12 combatentes por lado, para a tela continuar legível. */
export const MAX_PER_SIDE = 12;

/**
 * Tipos de casa do campo. Mata, colina e estrada vêm do mapa de verdade;
 * água bloqueia; muro e portão são a paliçada; vila é o terreno da colônia.
 */
export const CELL_KINDS = ["open", "forest", "hill", "road", "water", "wall", "gate", "town"] as const;

export type CellKind = (typeof CELL_KINDS)[number];

export interface BattleField {
  readonly width: number;
  readonly height: number;
  /** Casas em ordem de linha: índice = y * width + x. */
  readonly cells: readonly CellKind[];
  /** O centro da colônia (embaixo, no meio). */
  readonly center: Position;
  /** Pontos de vida do portão (0 = sem paliçada). */
  readonly gateHp: number;
  /** Pontos de entrada dos atacantes, na linha de cima. */
  readonly entries: readonly Position[];
}

export type BattleSide = "attack" | "defense";

/**
 * Papel na batalha.
 * - musket: soldado com mosquete;
 * - regular: soldado do Rei, mais disciplinado;
 * - militia: colono armado às pressas, só perto do centro;
 * - rider: batedor a cavalo, rápido e corpo a corpo;
 * - artillery: canhão, lento, dano em área;
 * - warrior: guerreiro de aldeia aliada que embosca na mata.
 */
export const BATTLE_ROLES = ["musket", "regular", "militia", "rider", "artillery", "warrior"] as const;

export type BattleRole = (typeof BATTLE_ROLES)[number];

export interface Combatant {
  /** Id na batalha ("a1", "d2"...). */
  readonly id: string;
  /** Unidade do mapa que este combatente representa, ou null. */
  readonly unitId: string | null;
  readonly side: BattleSide;
  readonly role: BattleRole;
  readonly hp: number;
  /** Dano de cada acerto. */
  readonly damage: number;
  /** Chance de acerto, em %. */
  readonly accuracy: number;
  /** Alcance em casas (1 = corpo a corpo). */
  readonly range: number;
  /** Passos entre dois ataques. */
  readonly reload: number;
  /** Passos para andar uma casa. */
  readonly step: number;
  /** Dano em área: também atinge quem está em volta do alvo. */
  readonly splash: boolean;
  /** Só entra em campo se for chamado (a milícia). */
  readonly reserve: boolean;
  /** Passos de espera antes de entrar em campo (a emboscada dos aliados chega no meio da batalha). */
  readonly delay: number;
}

export interface BattleSetup {
  readonly colonyId: string;
  readonly attacker: PlayerId;
  readonly defender: PlayerId;
  readonly field: BattleField;
  readonly combatants: readonly Combatant[];
  /** Seed da batalha: o mesmo posicionamento e as mesmas ordens dão o mesmo resultado. */
  readonly seed: number;
}

export interface DefenderPlacement {
  readonly id: string;
  readonly cell: Position;
}

export interface AttackerPlacement {
  readonly id: string;
  /** Índice da entrada (field.entries). */
  readonly entry: number;
  /** Onda: 0 entra logo, 1 depois de WAVE_GAP, e assim por diante. */
  readonly wave: number;
}

export interface BattlePlacement {
  readonly defense: readonly DefenderPlacement[];
  readonly attack: readonly AttackerPlacement[];
}

/**
 * Ordem com hora marcada.
 * - volley: todos os mosquetes da defesa atiram juntos;
 * - militia: os colonos da colônia lutam por um tempo;
 * - charge: as tropas do ataque correm por alguns segundos;
 * - retreat: o ataque recua e a batalha termina.
 */
export type BattleOrderKind = "volley" | "militia" | "charge" | "retreat";

export interface BattleOrder {
  readonly tick: number;
  readonly kind: BattleOrderKind;
}

export type BattleEnd = "center" | "routed" | "time" | "retreat";

export interface FighterResult {
  readonly id: string;
  readonly hp: number;
  /** Caiu (perdeu as armas ou recuou ferido). */
  readonly down: boolean;
  /** Quantos inimigos derrubou. */
  readonly knockouts: number;
  /** Entrou em campo. */
  readonly fought: boolean;
}

export interface BattleResult {
  readonly winner: BattleSide;
  readonly end: BattleEnd;
  readonly ticks: number;
  readonly fighters: readonly FighterResult[];
  /** A milícia foi chamada (a colônia perde a produção do turno). */
  readonly militiaCalled: boolean;
}

/** O que acontece num passo, para a tela reproduzir. */
export type FighterAction = "wait" | "idle" | "move" | "fire" | "melee" | "down";

export interface FighterFrame {
  readonly id: string;
  /** Posição no campo; -1 enquanto não entrou. */
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly action: FighterAction;
}

export interface Shot {
  readonly from: string;
  readonly to: Position;
  readonly hit: boolean;
}

export interface BattleFrame {
  readonly tick: number;
  readonly fighters: readonly FighterFrame[];
  readonly shots: readonly Shot[];
  readonly gateHp: number;
  /** Ordens executadas neste passo. */
  readonly orders: readonly BattleOrderKind[];
}

/** Batalha marcada contra uma colônia de um jogador humano, esperando ele posicionar a defesa. */
export interface PendingBattle {
  readonly setup: BattleSetup;
  /** Como o ataque vai entrar (entradas e ondas), já decidido por quem ataca. */
  readonly attack: readonly AttackerPlacement[];
  /** Posição da defesa, quando já está travada (null: o defensor ainda vai posicionar). */
  readonly defense: readonly DefenderPlacement[] | null;
  /** Jogador humano que joga esta batalha (o defensor, ou o atacante contra a IA). */
  readonly resolver: PlayerId;
}

/** Tudo o que é preciso para repetir uma batalha. */
export interface BattleRecord {
  readonly setup: BattleSetup;
  readonly placement: BattlePlacement;
  readonly orders: readonly BattleOrder[];
  readonly result: BattleResult;
}
