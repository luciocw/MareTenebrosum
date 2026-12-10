import { z } from "zod";

/** Um save ainda não validado: só sabemos que é um objeto com um número de versão. */
export type RawSave = Readonly<Record<string, unknown>>;

/** Converte um save da versão N para a versão N + 1. */
export type Migration = (save: RawSave) => RawSave;

/**
 * Migrações registradas, indexadas pela versão de ORIGEM.
 * Ao subir SAVE_VERSION de N para N + 1, acrescente aqui a entrada N, que transforma
 * um save vN num save vN+1 (preenchendo campos novos com valores padrão).
 * A v6 é a primeira versão com migrações: saves anteriores (só de desenvolvimento) não são lidos.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v7: campanhas. Toda partida anterior era nas Américas.
  6: (save) => ({ ...save, campaign: "americas" }),
  // v8: unidades fortificadas. Nenhuma unidade antiga estava fortificada.
  7: (save) => ({
    ...save,
    units: Array.isArray(save["units"])
      ? save["units"].map((unit: unknown) => (typeof unit === "object" && unit !== null ? { ...unit, fortified: false } : unit))
      : save["units"]
  }),
  // v9: pioneiros. Nenhuma estrada, campo arado ou tarefa nas partidas antigas.
  8: (save) => ({
    ...save,
    roads: [],
    plowed: [],
    units: Array.isArray(save["units"])
      ? save["units"].map((unit: unknown) => (typeof unit === "object" && unit !== null ? { ...unit, task: null } : unit))
      : save["units"]
  }),
  // v10: imigração. Docas variadas, todos os colonos livres e uma capela em cada colônia.
  9: (save) => ({
    ...save,
    units: mapObjects(save["units"], (unit) => ({ ...unit, origin: "free" })),
    players: mapObjects(save["players"], (player) => ({
      ...player,
      recruitPool: ["colonist", "servant", "farmer", "convict", "lumberjack", "pioneer"],
      crosses: 0,
      immigrantsArrived: 0
    })),
    colonies: mapObjects(save["colonies"], (colony) => ({
      ...colony,
      buildings: { ...(isRecord(colony["buildings"]) ? colony["buildings"] : {}), church: 1 }
    }))
  }),
  // v11: rotas automáticas. Nenhuma unidade antiga tinha rota.
  10: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, route: null })) }),
  // v12: relações com aldeias. Nenhuma missão, terra comprada ou tributo nas partidas antigas.
  11: (save) => ({
    ...save,
    settlements: mapObjects(save["settlements"], (settlement) => ({ ...settlement, mission: null, landGranted: [], lastTribute: -100 }))
  }),
  // v13: diplomacia com rivais. Nenhuma embaixada nem pedido pendente.
  12: (save) => ({ ...save, players: mapObjects(save["players"], (player) => ({ ...player, embassies: [], rivalDemand: null })) }),
  // v14: navio voltando ao porto de origem. Nenhum navio antigo estava a caminho.
  13: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, sailHome: false })) }),
  // v15: exploração automática. Nenhuma unidade antiga estava explorando.
  14: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, exploring: false })) }),
  // v16: prática nos ofícios e tempo de serviço começam do zero.
  15: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, practice: null, service: 0 })) }),
  // v17: nenhum navio antigo estava em reparo.
  16: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, repair: 0 })) }),
  // v18: corsários. Batalhas antigas no relatório eram todas com bandeira.
  17: (save) => ({
    ...save,
    reports: mapObjects(save["reports"], (event) =>
      event["kind"] === "navalBattle" ? { ...event, privateer: false, exposed: true } : event
    )
  }),
  // v19: tratados de fronteira. Nenhum assinado nas partidas antigas.
  18: (save) => ({ ...save, diplomacy: mapObjects(save["diplomacy"], (relation) => ({ ...relation, treaty: null })) }),
  // v20: alianças com aldeias. Nenhuma nas partidas antigas.
  19: (save) => ({ ...save, settlements: mapObjects(save["settlements"], (s) => ({ ...s, ally: null, allyDue: 0 })) }),
  // v21: rumores e escola. Partidas antigas seguem sem rumores; nenhuma colônia tinha aulas.
  20: (save) => ({ ...save, rumors: [], colonies: mapObjects(save["colonies"], (c) => ({ ...c, lessons: 0 })) }),
  // v22: cartas de evento. Nenhuma pendente.
  21: (save) => ({ ...save, players: mapObjects(save["players"], (p) => ({ ...p, pendingEvent: null, lastEventTurn: 0 })) }),
  // v23: modos de jogo. Toda partida anterior era completa.
  22: (save) => ({ ...save, mode: { kind: "campaign" } }),
  // v24: escolta. Nenhum navio escoltava outro.
  23: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, escort: null })) }),
  // v25: caixa de entrada por jogador, vazia.
  24: (save) => ({ ...save, players: mapObjects(save["players"], (p) => ({ ...p, inbox: [], history: [] })) }),
  // v26: pedidos da Coroa. Nenhum em andamento.
  // v27: necessidades dos colonos; ninguém começa insatisfeito.
  26: (save) => ({ ...save, colonies: mapObjects(save["colonies"], (c) => ({ ...c, wanting: false })) }),
  25: (save) => ({ ...save, players: mapObjects(save["players"], (p) => ({ ...p, crownRequest: null, lastCrownRequest: 0 })) }),
  // v28: batalhas de colônia. Ninguém era veterano.
  27: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, veteran: false })) }),
  // v29: batalhas pendentes. Nenhuma nas partidas antigas.
  28: (save) => ({ ...save, pendingBattles: [] }),
  // v30: habilidades e terreno nas batalhas. Batalhas marcadas são do defensor, ainda sem defesa;
  // ninguém esperava emboscada; nenhuma colônia tinha chamado a milícia.
  29: (save) => ({
    ...save,
    colonies: mapObjects(save["colonies"], (c) => ({ ...c, mustered: false })),
    pendingBattles: mapObjects(save["pendingBattles"], (b) => {
      const setup = isRecord(b["setup"]) ? b["setup"] : {};
      return {
        ...b,
        defense: null,
        resolver: setup["defender"],
        setup: { ...setup, combatants: mapObjects(setup["combatants"], (c) => ({ ...c, delay: 0 })) }
      };
    })
  }),
  // v31: pioneiros com rota de estrada. Nenhum nas partidas antigas.
  30: (save) => ({ ...save, units: mapObjects(save["units"], (unit) => ({ ...unit, roadTo: null })) }),
  // v32: ritmo da partida. As antigas eram todas no ritmo normal.
  31: (save) => ({ ...save, pace: "normal" }),
  // v33: registro de aldeias destruídas. Partidas antigas começam sem registro.
  32: (save) => ({ ...save, razed: [] })
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Aplica uma transformação a cada objeto de uma lista do save (o resto passa intacto). */
function mapObjects(list: unknown, update: (item: Record<string, unknown>) => Record<string, unknown>): unknown {
  return Array.isArray(list) ? list.map((item: unknown) => (isRecord(item) ? update(item) : item)) : list;
}

/** Primeira versão de save que ainda conseguimos abrir. */
export const OLDEST_SUPPORTED_VERSION = 6;

const versioned = z.object({ version: z.number().int() }).passthrough();

export type MigrationResult = { readonly ok: true; readonly save: RawSave } | { readonly ok: false; readonly error: string };

/** Aplica as migrações, uma versão por vez, até chegar na versão atual. */
export const migrateSave = (
  raw: unknown,
  target: number,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  oldest: number = OLDEST_SUPPORTED_VERSION
): MigrationResult => {
  const parsed = versioned.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "invalid-save" };
  let save: RawSave = parsed.data;
  let version = parsed.data.version;
  if (version > target) return { ok: false, error: "save-from-newer-version" };
  if (version < oldest) return { ok: false, error: "save-too-old" };
  while (version < target) {
    const migration = migrations[version];
    if (migration === undefined) return { ok: false, error: `missing-migration-v${version}` };
    version += 1;
    save = { ...migration(save), version };
  }
  return { ok: true, save };
};
