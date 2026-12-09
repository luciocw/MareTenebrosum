/**
 * Batalhas pendentes: quando um jogador humano é atacado numa colônia, a batalha fica marcada
 * (e salva) até ele posicionar a defesa. Fechar o app no meio não muda nada: a seed é a mesma.
 */
import type { GameEvent, GameState, PlayerId } from "../types.ts";
import { applyBattleResult, autoResolve } from "./apply.ts";
import { autoPlace, completeDefense, isValidDefense, setupBattle } from "./setup.ts";
import type { AttackerPlacement, BattleOrder, BattleRecord, DefenderPlacement, PendingBattle } from "./types.ts";

export type PendingError = "no-battle" | "not-your-battle" | "invalid-placement" | "battle-expired";

export type PendingResult =
  | { readonly ok: true; readonly state: GameState; readonly record: BattleRecord; readonly event: GameEvent }
  | { readonly ok: false; readonly error: PendingError };

/** A batalha marcada contra esta colônia, se houver. */
export const pendingBattleAt = (state: GameState, colonyId: string): PendingBattle | null =>
  state.pendingBattles.find((b) => b.setup.colonyId === colonyId) ?? null;

/** Batalhas esperando a defesa deste jogador. */
export const pendingBattlesFor = (state: GameState, playerId: PlayerId): PendingBattle[] =>
  state.pendingBattles.filter((b) => b.setup.defender === playerId);

/** Quem defende é um jogador humano (que posiciona a defesa na tela)? */
export const defendsInPerson = (state: GameState, playerId: PlayerId): boolean => {
  const player = state.players.find((p) => p.id === playerId);
  return player !== undefined && !player.ai && !player.crown;
};

/**
 * Marca a batalha: os atacantes gastam o turno e esperam. Um segundo ataque à mesma colônia
 * no mesmo turno junta as tropas na batalha já marcada.
 */
export const schedulePendingBattle = (
  state: GameState,
  attackerIds: readonly string[],
  colonyId: string,
  attack?: readonly AttackerPlacement[]
): GameState | null => {
  const existing = pendingBattleAt(state, colonyId);
  const previous = existing?.setup.combatants.filter((c) => c.side === "attack").flatMap((c) => (c.unitId === null ? [] : [c.unitId])) ?? [];
  const ids = [...new Set([...previous, ...attackerIds])];
  const setup = setupBattle(state, ids, colonyId);
  if (setup === null) return null;
  const valid = attack !== undefined && attack.length > 0 && existing === null ? attack : autoPlace(setup, "attack").attack;
  const battle: PendingBattle = { setup, attack: valid };
  return {
    ...state,
    units: state.units.map((u) => (ids.includes(u.id) ? { ...u, movesLeft: 0, destination: null, fortified: false } : u)),
    pendingBattles: [...state.pendingBattles.filter((b) => b.setup.colonyId !== colonyId), battle]
  };
};

const withoutBattle = (state: GameState, colonyId: string): GameState => ({
  ...state,
  pendingBattles: state.pendingBattles.filter((b) => b.setup.colonyId !== colonyId)
});

/**
 * Resolve a batalha marcada com a defesa escolhida (ou automática, se `defense` for null).
 * Só o dono da colônia resolve; se a colônia mudou de dono antes, a batalha é cancelada.
 */
export const resolvePendingBattle = (
  state: GameState,
  colonyId: string,
  defense: readonly DefenderPlacement[] | null,
  orders: readonly BattleOrder[] = []
): PendingResult => {
  const battle = pendingBattleAt(state, colonyId);
  if (battle === null) return { ok: false, error: "no-battle" };
  if (battle.setup.defender !== state.currentPlayerId) return { ok: false, error: "not-your-battle" };
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined || colony.owner !== battle.setup.defender) return { ok: false, error: "battle-expired" };
  if (defense !== null && !isValidDefense(battle.setup, defense)) return { ok: false, error: "invalid-placement" };
  const chosen = completeDefense(battle.setup, defense ?? []);
  const record = autoResolve(battle.setup, { defense: chosen, attack: battle.attack }, orders);
  const applied = applyBattleResult(withoutBattle(state, colonyId), battle.setup, record.result);
  const won = record.result.winner === "attack";
  const event: GameEvent = {
    kind: "attacked",
    attacker: battle.setup.attacker,
    defender: battle.setup.defender,
    attackerWon: won,
    colonyId,
    captured: won
  };
  return { ok: true, state: applied, record, event };
};

/** Fallback: resolve automaticamente tudo o que este jogador deixou pendente (ou descarta o que expirou). */
export const resolveAllPending = (state: GameState, playerId: PlayerId): { readonly state: GameState; readonly events: GameEvent[] } => {
  const events: GameEvent[] = [];
  let current = state;
  for (const battle of pendingBattlesFor(state, playerId)) {
    const result = resolvePendingBattle({ ...current, currentPlayerId: playerId }, battle.setup.colonyId, null);
    if (result.ok) {
      current = { ...result.state, currentPlayerId: current.currentPlayerId };
      events.push(result.event);
    } else {
      current = withoutBattle(current, battle.setup.colonyId);
    }
  }
  return { state: current, events };
};
