import { chronicle, type ChronicleEntry, type GameState } from "@mare/engine";
import { useState } from "react";
import { PILOT_KEYS } from "../i18n/cast.ts";
import { useTranslate, type Translate } from "../i18n/i18n.tsx";
import type { MessageKey } from "../i18n/ptBR.ts";

const ENDING_KEYS: Readonly<Record<Extract<ChronicleEntry, { kind: "ending" }>["outcome"], MessageKey>> = {
  won: "chronicle.ending.won",
  autonomy: "chronicle.ending.autonomy",
  lost: "chronicle.ending.lost",
  timeUp: "chronicle.ending.timeUp",
  ongoing: "chronicle.ending.ongoing"
};

/** Uma ou mais frases para cada fato da crônica. */
const sentences = (entry: ChronicleEntry, t: Translate, expedition: boolean): string[] => {
  switch (entry.kind) {
    case "arrival":
      return [t("chronicle.arrival", { year: entry.year })];
    case "firstColony":
      return [t("chronicle.firstColony", { year: entry.year })];
    case "peak":
      return [t("chronicle.peak", { year: entry.year, population: entry.population, colonies: entry.colonies })];
    case "council":
      return [t("chronicle.council", { count: entry.count })];
    case "peoples": {
      const lines: string[] = [];
      if (entry.pacts > 0) lines.push(t("chronicle.peoples.pact", { pacts: entry.pacts }));
      if (entry.confederations > 0) lines.push(t("chronicle.peoples.confederation", { confederations: entry.confederations }));
      if (entry.razed > 0) lines.push(t("chronicle.peoples.razed", { razed: entry.razed }));
      return lines.length > 0 ? lines : [t("chronicle.peoples.quiet")];
    }
    case "declared":
      return [t("chronicle.declared", { year: entry.year })];
    case "ending":
      return [t(expedition && entry.outcome === "timeUp" ? "chronicle.ending.expedition" : ENDING_KEYS[entry.outcome], { year: entry.year })];
  }
};

/** Crônica da partida, narrada pelo piloto: a história da colônia em poucas frases, pronta para copiar. */
export const Chronicle = ({ game }: { readonly game: GameState }) => {
  const t = useTranslate();
  const [copied, setCopied] = useState(false);
  const by = t("chronicle.by", { pilot: t(PILOT_KEYS[game.campaign]) });
  const lines = chronicle(game, game.currentPlayerId).flatMap((entry) => sentences(entry, t, game.mode.kind === "expedition"));
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText([t("game.title"), by, ...lines].join("\n"));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="chronicle">
      <h2>{t("chronicle.title")}</h2>
      <p className="chronicle__by">{by}</p>
      <p className="chronicle__text">{lines.join(" ")}</p>
      <button type="button" className="ink-button" onClick={() => void copy()}>
        {copied ? t("outcome.copied") : t("chronicle.copy")}
      </button>
    </div>
  );
};
