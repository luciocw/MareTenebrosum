import { z } from "zod";
import { BUILDINGS, GOODS } from "./economy.ts";
import { CAMPAIGNS } from "./campaigns.ts";
import { FATHERS } from "./fathers.ts";
import { RECRUIT_PROFILES } from "./immigration.ts";
import { TRIBES } from "./natives.ts";
import { NATIONS, TERRAINS, UNIT_KINDS } from "./rules.ts";
import { migrateSave } from "./migrations.ts";
import { BATTLE_ROLES, CELL_KINDS } from "./battle/types.ts";
import type { GameState } from "./types.ts";

/**
 * Versão do formato de save. Suba quando o formato mudar e registre a migração em migrations.ts.
 * v2: colônias, trabalho dos colonos e relatório do turno.
 * v3: ouro, mercado, impostos, viagens à Europa e carga nos navios.
 * v4: aldeias nativas e ofícios aprendidos.
 * v5: rivais com IA, diplomacia e combate.
 * v6: sinos, conselho de personagens, independência e fim de partida.
 * v7: campanhas (Américas, Vinland, Oceania).
 * v8: unidades fortificadas.
 * v9: pioneiros (estradas, campos arados, tarefas).
 * v10: imigração (docas variadas, origem dos colonos, cruzes, igreja).
 * v11: rotas automáticas de navios e carroças.
 * v12: missões, terras compradas e tributos nas aldeias; convertidos.
 * v13: embaixadas e pedidos de ouro das potências rivais.
 * v14: navios que voltam sozinhos ao porto de origem.
 * v15: exploração automática.
 * v16: prática nos ofícios e tempo de serviço.
 * v17: combate naval (navios avariados em reparo) e fragatas.
 * v18: corsários.
 * v19: tratados de fronteira.
 * v20: alianças com aldeias.
 * v21: rumores no mapa e escola.
 * v22: cartas de evento.
 * v23: modo Expedição e desafio do dia.
 * v24: escolta de navios.
 * v25: dois jogadores no mesmo aparelho (caixa de entrada por jogador) e histórico para o gráfico final.
 * v26: pedidos da Coroa.
 */
export const SAVE_VERSION = 33;

const positionSchema = z.object({ x: z.number().int(), y: z.number().int() });
const amountsSchema = z.record(z.enum(GOODS), z.number().int());

const jobSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tile"), position: positionSchema, good: z.enum(GOODS) }),
  z.object({ kind: z.literal("building"), building: z.enum(BUILDINGS) })
]);

const eventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("colonyFounded"), colonyId: z.string() }),
  z.object({ kind: z.literal("colonyGrew"), colonyId: z.string(), unitId: z.string() }),
  z.object({ kind: z.literal("colonistStarved"), colonyId: z.string() }),
  z.object({ kind: z.literal("colonyWants"), colonyId: z.string(), demand: z.number().int().min(0) }),
  z.object({ kind: z.literal("colonyContent"), colonyId: z.string() }),
  z.object({ kind: z.literal("weather"), weather: z.enum(["harshWinter", "storms"]) }),
  z.object({ kind: z.literal("buildingCompleted"), colonyId: z.string(), building: z.enum(BUILDINGS), level: z.number().int() }),
  z.object({ kind: z.literal("explorationDone"), unitId: z.string() }),
  z.object({ kind: z.literal("roadRouteDone"), unitId: z.string() }),
  z.object({ kind: z.literal("roadRouteStopped"), unitId: z.string(), reason: z.enum(["no-tools", "no-path"]) }),
  z.object({ kind: z.literal("rivalDemand"), from: z.string(), gold: z.number().int() }),
  z.object({ kind: z.literal("convertJoined"), playerId: z.string(), settlementId: z.string(), unitId: z.string() }),
  z.object({ kind: z.literal("immigrantArrived"), playerId: z.string(), profile: z.enum(RECRUIT_PROFILES) }),
  z.object({
    kind: z.literal("improvementDone"),
    unitId: z.string(),
    work: z.enum(["road", "plow", "clear"]),
    lumber: z.number().int()
  }),
  z.object({ kind: z.literal("skillLearned"), unitId: z.string(), good: z.enum(GOODS) }),
  z.object({ kind: z.literal("promoted"), unitId: z.string(), origin: z.enum(["free", "servant", "convict", "convert"]) }),
  z.object({ kind: z.literal("unitBuilt"), colonyId: z.string(), unit: z.enum(UNIT_KINDS) }),
  z.object({ kind: z.literal("constructionNeedsTools"), colonyId: z.string(), building: z.union([z.enum(BUILDINGS), z.literal("wagon"), z.literal("artillery")]), tools: z.number().int() }),
  z.object({ kind: z.literal("goodsSpoiled"), colonyId: z.string(), good: z.enum(GOODS), amount: z.number().int() }),
  z.object({ kind: z.literal("shipReachedEurope"), unitId: z.string() }),
  z.object({ kind: z.literal("shipReachedNewWorld"), unitId: z.string() }),
  z.object({
    kind: z.literal("colonyRaided"),
    colonyId: z.string(),
    settlementId: z.string(),
    good: z.enum(GOODS).nullable(),
    amount: z.number().int()
  }),
  z.object({ kind: z.literal("raidRepelled"), colonyId: z.string(), settlementId: z.string() }),
  z.object({
    kind: z.literal("allyRaid"),
    settlementId: z.string(),
    colonyId: z.string(),
    good: z.enum(GOODS).nullable(),
    amount: z.number().int()
  }),
  z.object({ kind: z.literal("allyGiftDue"), settlementId: z.string() }),
  z.object({ kind: z.literal("crownRequestDone"), playerId: z.string(), gold: z.number().int(), tax: z.number().int() }),
  z.object({ kind: z.literal("crownRequestFailed"), playerId: z.string(), tax: z.number().int() }),
  z.object({
    kind: z.literal("rumorExplored"),
    owner: z.string(),
    outcome: z.enum(["nothing", "gold", "ruins", "colonist", "map", "ambush", "ambushRepelled"]),
    amount: z.number().int()
  }),
  z.object({
    kind: z.literal("taught"),
    colonyId: z.string(),
    unitId: z.string(),
    change: z.enum(["skill", "freed", "pardoned"]),
    good: z.enum(GOODS).nullable()
  }),
  z.object({ kind: z.literal("allianceEnded"), settlementId: z.string() }),
  z.object({ kind: z.literal("peopleStance"), tribe: z.enum(TRIBES), stance: z.enum(["confederation", "watchful", "pact"]) }),
  z.object({ kind: z.literal("villageFounded"), tribe: z.enum(TRIBES), settlementId: z.string() }),
  z.object({ kind: z.literal("warDeclared"), by: z.string(), against: z.string() }),
  z.object({ kind: z.literal("peaceSigned"), with: z.string() }),
  z.object({ kind: z.literal("fatherJoined"), father: z.enum(FATHERS) }),
  z.object({ kind: z.literal("royalLanding"), count: z.number().int() }),
  z.object({ kind: z.literal("battleLooming"), attacker: z.string(), defender: z.string(), colonyId: z.string() }),
  z.object({
    kind: z.literal("navalBattle"),
    attacker: z.string(),
    defender: z.string(),
    attackerWon: z.boolean(),
    sunk: z.boolean(),
    plunder: z.number().int().nonnegative(),
    privateer: z.boolean(),
    exposed: z.boolean()
  }),
  z.object({
    kind: z.literal("attacked"),
    attacker: z.string(),
    defender: z.string(),
    attackerWon: z.boolean(),
    colonyId: z.string().nullable(),
    captured: z.boolean()
  })
]);

const battleSetupSchema = z.object({
  colonyId: z.string(),
  attacker: z.string(),
  defender: z.string(),
  field: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    cells: z.array(z.enum(CELL_KINDS)),
    center: positionSchema,
    gateHp: z.number().int().nonnegative(),
    entries: z.array(positionSchema)
  }),
  combatants: z.array(
    z.object({
      id: z.string(),
      unitId: z.string().nullable(),
      side: z.enum(["attack", "defense"]),
      role: z.enum(BATTLE_ROLES),
      hp: z.number().int().positive(),
      damage: z.number().int().nonnegative(),
      accuracy: z.number().int().min(0).max(100),
      range: z.number().int().positive(),
      reload: z.number().int().positive(),
      step: z.number().int().positive(),
      splash: z.boolean(),
      reserve: z.boolean(),
      delay: z.number().int().nonnegative()
    })
  ),
  seed: z.number().int()
});

const marketSchema = z.record(z.enum(GOODS), z.object({ bid: z.number().int(), pressure: z.number().int() }));

const gameStateSchema: z.ZodType<GameState> = z.object({
  version: z.literal(SAVE_VERSION),
  campaign: z.enum(CAMPAIGNS),
  roads: z.array(z.number().int().min(0)),
  plowed: z.array(z.number().int().min(0)),
  seed: z.number().int(),
  turn: z.number().int().positive(),
  year: z.number().int(),
  map: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    tiles: z.array(z.enum(TERRAINS))
  }),
  players: z.array(
    z.object({
      id: z.string(),
      nation: z.enum(NATIONS),
      ai: z.boolean(),
      explored: z.array(z.number().int().min(0).max(1)),
      gold: z.number().int(),
      taxRate: z.number().int().min(0).max(100),
      market: marketSchema,
      boycotts: z.array(z.enum(GOODS)),
      taxDemand: z.object({ rate: z.number().int(), good: z.enum(GOODS) }).nullable(),
      tradeVolume: z.number().int().min(0),
      nextTaxReview: z.number().int(),
      recruitPrice: z.number().int().positive(),
      recruitPool: z.array(z.enum(RECRUIT_PROFILES)),
      crosses: z.number().min(0),
      immigrantsArrived: z.number().int().min(0),
      embassies: z.array(z.string()),
      rivalDemand: z.object({ from: z.string(), gold: z.number().int().min(0) }).nullable(),
      pendingEvent: z
        .object({
          card: z.enum(["storm", "harvest", "fever", "deserter", "merchant", "chapel", "nativeGifts", "silver"]),
          colonyId: z.string().nullable(),
          unitId: z.string().nullable(),
          otherId: z.string().nullable()
        })
        .nullable(),
      lastEventTurn: z.number().int(),
      inbox: z.array(eventSchema),
      crownRequest: z
        .object({
          kind: z.enum(["ship", "found", "grow", "explore"]),
          good: z.enum(GOODS).nullable(),
          target: z.number().int().positive(),
          baseline: z.number().int().nonnegative(),
          progress: z.number().int().nonnegative(),
          due: z.number().int(),
          rewardGold: z.number().int().nonnegative(),
          rewardTax: z.number().int().nonnegative(),
          accepted: z.boolean()
        })
        .nullable(),
      lastCrownRequest: z.number().int(),
      history: z.array(
        z.object({
          turn: z.number().int(),
          population: z.number().int().nonnegative(),
          colonies: z.number().int().nonnegative(),
          gold: z.number().int()
        })
      ),
      crown: z.boolean(),
      fathers: z.array(z.enum(FATHERS)),
      fatherCandidates: z.array(z.enum(FATHERS)),
      chosenFather: z.enum(FATHERS).nullable(),
      fatherProgress: z.number().int().min(0),
      independence: z.enum(["colony", "declared"]),
      declaredTurn: z.number().int().nullable(),
      refRemaining: z.number().int().min(0)
    })
  ),
  currentPlayerId: z.string(),
  units: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(UNIT_KINDS),
      owner: z.string(),
      position: positionSchema,
      movesLeft: z.number().int().min(0),
      carriedBy: z.string().nullable(),
      destination: positionSchema.nullable(),
      work: z.object({ colonyId: z.string(), job: jobSchema }).nullable(),
      europe: z
        .object({
          status: z.enum(["outbound", "docked", "inbound"]),
          turnsLeft: z.number().int().min(0),
          returnTo: positionSchema
        })
        .nullable(),
      goods: amountsSchema,
      skill: z.enum(GOODS).nullable(),
      fortified: z.boolean(),
      origin: z.enum(["free", "servant", "convict", "convert"]),
      sailHome: z.boolean(),
      exploring: z.boolean(),
      roadTo: positionSchema.nullable(),
      repair: z.number().int().nonnegative(),
      escort: z.string().nullable(),
      practice: z.object({ good: z.enum(GOODS), turns: z.number().int().nonnegative() }).nullable(),
      service: z.number().int().nonnegative(),
      veteran: z.boolean(),
      route: z
        .object({
          stops: z.array(z.object({ target: z.string(), load: z.array(z.enum(GOODS)) })),
          next: z.number().int().min(0)
        })
        .nullable(),
      task: z.object({ kind: z.enum(["road", "plow", "clear"]), turnsLeft: z.number().int().min(0) }).nullable()
    })
  ),
  nextUnitId: z.number().int().positive(),
  colonies: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      owner: z.string(),
      position: positionSchema,
      buildings: z.record(z.enum(BUILDINGS), z.number().int().min(0)),
      storage: amountsSchema,
      construction: z.union([z.enum(BUILDINGS), z.literal("wagon"), z.literal("artillery")]).nullable(),
      hammers: z.number().int().min(0),
      liberty: z.number().int().min(0),
      lessons: z.number().int().min(0),
      wanting: z.boolean(),
      mustered: z.boolean()
    })
  ),
  nextColonyId: z.number().int().positive(),
  diplomacy: z.array(
    z.object({
      a: z.string(),
      b: z.string(),
      stance: z.enum(["peace", "war"]),
      tension: z.number().int().min(0).max(100),
      since: z.number().int(),
      treaty: z.number().int().nullable()
    })
  ),
  outcome: z.enum(["won", "lost", "autonomy", "timeUp"]).nullable(),
  settlements: z.array(
    z.object({
      id: z.string(),
      tribe: z.enum(TRIBES),
      position: positionSchema,
      attitude: z.number().int().min(0).max(100),
      taught: z.boolean(),
      visited: z.boolean(),
      saturation: z.number().int().min(0),
      stock: z.number().int().min(0),
      mission: z.string().nullable(),
      landGranted: z.array(z.string()),
      lastTribute: z.number().int(),
      ally: z.string().nullable(),
      allyDue: z.number().int()
    })
  ),
  razed: z.array(z.object({ tribe: z.enum(TRIBES), by: z.string(), year: z.number().int() })),
  reports: z.array(eventSchema),
  rumors: z.array(positionSchema),
  mode: z.union([
    z.object({ kind: z.literal("campaign") }),
    z.object({ kind: z.literal("expedition"), turns: z.number().int().positive(), daily: z.string().nullable() })
  ]),
  pace: z.enum(["normal", "fast"]),
  pendingBattles: z.array(
    z.object({
      setup: battleSetupSchema,
      attack: z.array(z.object({ id: z.string(), entry: z.number().int().nonnegative(), wave: z.number().int().nonnegative() })),
      defense: z.array(z.object({ id: z.string(), cell: positionSchema })).nullable(),
      resolver: z.string()
    })
  )
});

export type LoadResult = { readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly error: string };

export const serializeGame = (state: GameState): string => JSON.stringify(state);

/** Lê um save e valida tudo antes de devolver o estado. */
export const deserializeGame = (json: string): LoadResult => {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "invalid-json" };
  }

  const migrated = migrateSave(raw, SAVE_VERSION);
  if (!migrated.ok) return { ok: false, error: migrated.error };

  const parsed = gameStateSchema.safeParse(migrated.save);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "invalid-save" };

  const { map } = parsed.data;
  if (map.tiles.length !== map.width * map.height) return { ok: false, error: "invalid-map-size" };
  return { ok: true, state: parsed.data };
};
