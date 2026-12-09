/**
 * Batalhas marcadas: quando um jogador humano é atacado numa colônia (ou ataca a IA e quer
 * assistir e dar ordens), a batalha fica salva no jogo até ele jogá-la. Fechar o app no meio
 * não muda nada: a seed, o posicionamento travado e o resultado são os mesmos.
 */
import type { GameEvent, GameState, PlayerId } from "../types.ts";
import { applyBattleResult, autoResolve } from "./apply.ts";
import { autoPlace, completeDefense, isValidDefense, setupBattle } from "./setup.ts";
import { ORDER_SIDE } from "./simulate.ts";
import type { AttackerPlacement, BattleOrder, BattleRecord, BattleSide, DefenderPlacement, PendingBattle } from "./types.ts";

export type PendingError = "no-battle" | "not-your-battle" | "invalid-placement" | "battle-expired" | "defense-locked";

export type PendingResult =
  | { readonly ok: true; readonly state: GameState; readonly record: BattleRecord; readonly event: GameEvent }
  | { readonly ok: false; readonly error: PendingError };

/** A batalha marcada contra esta colônia, se houver. */
export const pendingBattleAt = (state: GameState, colonyId: string): PendingBattle | null =>
  state.pendingBattles.find((b) => b.setup.colonyId === colonyId) ?? null;

/** Batalhas que este jogador precisa jogar. */
export const pendingBattlesFor = (state: GameState, playerId: PlayerId): PendingBattle[] =>
  state.pendingBattles.filter((b) => b.resolver === playerId);

/** Lado de quem joga a batalha marcada. */
export const resolverSide = (battle: PendingBattle): BattleSide => (battle.resolver === battle.setup.attacker ? "attack" : "defense");

/** Quem defende é um jogador humano (que posiciona a defesa na tela)? */
export const defendsInPerson = (state: GameState, playerId: PlayerId): boolean => {
  const player = state.players.find((p) => p.id === playerId);
  return player !== undefined && !player.ai && !player.crown;
};

export interface ScheduleOptions {
  /** Como o ataque entra; sem isso, entradas automáticas. */
  readonly attack?: readonly AttackerPlacement[];
  /** Quem joga: por padrão o defensor. */
  readonly resolver?: PlayerId;
  /** Defesa já posicionada (a da IA, quando quem joga é o atacante). */
  readonly lockedDefense?: boolean;
}

/**
 * Marca a batalha: os atacantes gastam o turno e esperam. Um segundo ataque à mesma colônia
 * no mesmo turno junta as tropas na batalha já marcada.
 */
export const schedulePendingBattle = (state: GameState, attackerIds: readonly string[], colonyId: string, options: ScheduleOptions = {}): GameState | null => {
  const existing = pendingBattleAt(state, colonyId);
  const previous = existing?.setup.combatants.filter((c) => c.side === "attack").flatMap((c) => (c.unitId === null ? [] : [c.unitId])) ?? [];
  const ids = [...new Set([...previous, ...attackerIds])];
  const setup = setupBattle(state, ids, colonyId);
  if (setup === null) return null;
  const attack = options.attack !== undefined && options.attack.length > 0 && existing === null ? options.attack : autoPlace(setup, "attack").attack;
  const battle: PendingBattle = {
    setup,
    attack,
    defense: options.lockedDefense === true ? autoPlace(setup, "defense").defense : null,
    resolver: options.resolver ?? setup.defender
  };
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

const check = (state: GameState, colonyId: string): PendingBattle | PendingError => {
  const battle = pendingBattleAt(state, colonyId);
  if (battle === null) return "no-battle";
  if (battle.resolver !== state.currentPlayerId) return "not-your-battle";
  const colony = state.colonies.find((c) => c.id === colonyId);
  if (colony === undefined || colony.owner !== battle.setup.defender) return "battle-expired";
  return battle;
};

/**
 * Trava a defesa escolhida antes de lutar: daqui em diante, fechar o app e voltar
 * só oferece "continuar" ou "resolver automaticamente" — com esta mesma defesa.
 */
export const lockDefense = (state: GameState, colonyId: string, defense: readonly DefenderPlacement[]): { ok: true; state: GameState } | { ok: false; error: PendingError } => {
  const battle = check(state, colonyId);
  if (typeof battle === "string") return { ok: false, error: battle };
  if (battle.defense !== null) return { ok: false, error: "defense-locked" };
  if (!isValidDefense(battle.setup, defense)) return { ok: false, error: "invalid-placement" };
  const locked: PendingBattle = { ...battle, defense: completeDefense(battle.setup, defense) };
  return { ok: true, state: { ...state, pendingBattles: state.pendingBattles.map((b) => (b === battle ? locked : b)) } };
};

/**
 * Resolve a batalha marcada. A defesa é a travada; se ainda não há, a escolhida aqui
 * (ou a automática, com `defense` null). Com as ordens de quem jogou ao vivo, o computador
 * comanda só o outro lado (ordens do outro lado são ignoradas); com "auto", os dois.
 */
export const resolvePendingBattle = (
  state: GameState,
  colonyId: string,
  defense: readonly DefenderPlacement[] | null,
  orders: readonly BattleOrder[] | "auto" = "auto"
): PendingResult => {
  const battle = check(state, colonyId);
  if (typeof battle === "string") return { ok: false, error: battle };
  if (battle.defense === null && defense !== null && !isValidDefense(battle.setup, defense)) return { ok: false, error: "invalid-placement" };
  const chosen = battle.defense ?? completeDefense(battle.setup, defense ?? []);
  const side = resolverSide(battle);
  const placement = { defense: chosen, attack: battle.attack };
  const record =
    orders === "auto"
      ? autoResolve(battle.setup, placement)
      : autoResolve(battle.setup, placement, orders.filter((o) => ORDER_SIDE[o.kind] === side), [otherSide(side)]);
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

const otherSide = (side: BattleSide): BattleSide => (side === "attack" ? "defense" : "attack");

/** Fallback: resolve automaticamente tudo o que este jogador deixou marcado (ou descarta o que expirou). */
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
