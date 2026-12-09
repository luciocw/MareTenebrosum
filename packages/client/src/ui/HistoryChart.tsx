import type { HistoryPoint } from "@mare/engine";
import { useTranslate } from "../i18n/i18n.tsx";

interface HistoryChartProps {
  readonly history: readonly HistoryPoint[];
}

const WIDTH = 280;
const HEIGHT = 120;
const PAD = 22;

/** Gráfico simples da partida: população e colônias ao longo dos turnos. */
export const HistoryChart = ({ history }: HistoryChartProps) => {
  const t = useTranslate();
  if (history.length < 2) return null;
  const first = history[0]?.turn ?? 1;
  const last = history.at(-1)?.turn ?? first + 1;
  const top = Math.max(1, ...history.map((h) => h.population));
  const x = (turn: number): number => PAD + ((turn - first) / Math.max(1, last - first)) * (WIDTH - PAD - 6);
  const y = (value: number): number => HEIGHT - PAD - (value / top) * (HEIGHT - PAD - 8);
  const line = (pick: (h: HistoryPoint) => number): string => history.map((h) => `${x(h.turn).toFixed(1)},${y(pick(h)).toFixed(1)}`).join(" ");
  return (
    <figure className="history-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t("chart.title")}>
        <line x1={PAD} y1={HEIGHT - PAD} x2={WIDTH - 6} y2={HEIGHT - PAD} className="history-chart__axis" />
        <line x1={PAD} y1={8} x2={PAD} y2={HEIGHT - PAD} className="history-chart__axis" />
        <polyline points={line((h) => h.population)} className="history-chart__population" />
        <polyline points={line((h) => h.colonies)} className="history-chart__colonies" />
        <text x={PAD - 4} y={12} textAnchor="end" className="history-chart__label">
          {top}
        </text>
        <text x={PAD} y={HEIGHT - 6} className="history-chart__label">
          {first}
        </text>
        <text x={WIDTH - 6} y={HEIGHT - 6} textAnchor="end" className="history-chart__label">
          {last}
        </text>
      </svg>
      <figcaption>
        <span className="history-chart__key history-chart__key--population">{t("chart.population")}</span>
        <span className="history-chart__key history-chart__key--colonies">{t("chart.colonies")}</span>
        <span>{t("chart.turns")}</span>
      </figcaption>
    </figure>
  );
};
