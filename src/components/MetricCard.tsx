import type { SummaryCard } from "../lib/types";
import { StatusBadge } from "./StatusBadge";

type MetricCardProps = {
  card: SummaryCard;
};

export function MetricCard({ card }: MetricCardProps) {
  return (
    <article className="metric-card panel">
      <div className="metric-card-header">
        <span className="metric-label">{card.label}</span>
        <StatusBadge tone={card.tone}>{card.tone}</StatusBadge>
      </div>

      <strong className="metric-value">{card.value}</strong>
      <p className="metric-delta">{card.delta}</p>
    </article>
  );
}