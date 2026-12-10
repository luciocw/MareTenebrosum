import type { GameState } from "@mare/engine";
import type { Cue } from "../audio/sound.ts";
import type { MessageKey } from "../i18n/ptBR.ts";
import type { UiState } from "./uiReducer.ts";

/** Linhas do diário que pedem um som próprio. As demais linhas de "journal." vindas de erros soam como erro. */
const JOURNAL_CUES: Partial<Record<MessageKey, Cue | null>> = {
  "journal.welcome": null,
  "journal.turnBegins": null,
  "journal.allDone": null,
  "journal.colonyFounded": "found",
  "journal.colonyGrew": "bell",
  "journal.colonistStarved": "defeat",
  "journal.colonyWants": "defeat",
  "journal.buildingCompleted": "build",
  "journal.constructionNeedsTools": null,
  "journal.goodsSpoiled": null,
  "journal.shipReachedEurope": "sail",
  "journal.shipReachedNewWorld": "sail",
  "journal.taxAccepted": "letter",
  "journal.boycott": "letter",
  "journal.native.gift": "coin",
  "journal.native.tales": null,
  "journal.native.welcome": "select",
  "journal.native.learned": "bell",
  "journal.native.victory": "combat",
  "journal.native.defeat": "combat",
  "journal.native.sold": "coin",
  "journal.native.bought": "coin",
  "journal.native.giftGiven": "coin",
  "journal.colonyRaided": "combat",
  "journal.colonyRaidedEmpty": "combat",
  "journal.raidRepelled": "combat",
  "journal.warDeclared": "combat",
  "journal.peaceSigned": "letter",
  "journal.peaceRefused": "letter",
  "journal.attackWon": "combat",
  "journal.attackLost": "combat",
  "journal.defenseWon": "combat",
  "journal.defenseLost": "combat",
  "journal.colonyCaptured": "combat",
  "journal.colonyConquered": "combat",
  "journal.fatherJoined": "bell",
  "journal.royalLanding": "combat",
  "journal.independenceDeclared": "bell"
};

const playerGold = (game: GameState): number => game.players.find((p) => p.id === game.currentPlayerId)?.gold ?? 0;

/**
 * Decide qual som tocar comparando o estado antes e depois de uma ação.
 * Função pura: fácil de testar e sem tocar em áudio.
 */
export const cueFor = (before: UiState, after: UiState): Cue | null => {
  const old = before.game;
  const now = after.game;
  if (now === null) return null;
  if (old === null) return "turn";
  if (now.outcome !== null && old.outcome === null) return now.outcome === "won" || now.outcome === "autonomy" ? "victory" : "defeat";

  if (after.journal !== before.journal) {
    for (const entry of after.journal) {
      const cue = JOURNAL_CUES[entry.key];
      if (cue !== undefined && cue !== null) return cue;
    }
    const first = after.journal[0];
    if (first !== undefined && JOURNAL_CUES[first.key] === undefined && first.key.startsWith("journal.")) return "error";
  }

  if (now.turn !== old.turn) return "turn";
  if (playerGold(now) !== playerGold(old)) return "coin";
  if (now.units !== old.units) return "step";
  if (after.selectedUnitId !== before.selectedUnitId) return "select";
  return null;
};
