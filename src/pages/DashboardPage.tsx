import { useEffect, useState } from "react";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { MetricCard } from "../components/MetricCard";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import { getDashboardOverview, getErrorMessage } from "../lib/api";
import { formatDate, sentenceFromMilestoneStatus, sentenceFromSeverity } from "../lib/formatters";
import type { ApiResult, DashboardOverview } from "../lib/types";

export function DashboardPage() {
  const [result, setResult] = useState<ApiResult<DashboardOverview> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      try {
        const response = await getDashboardOverview();
        if (mounted) {
          setResult(response);
          setErrorMessage(null);
        }
      } catch (error) {
        if (mounted) {
          setErrorMessage(getErrorMessage(error));
        }
      }
    }

    void loadDashboard();

    return () => {
      mounted = false;
    };
  }, []);

  if (!result && !errorMessage) {
    return <div className="panel loading-state">Cargando resumen general...</div>;
  }

  if (!result) {
    return (
      <div className="panel">
        <FeedbackBanner tone="error" message={errorMessage ?? "No fue posible cargar el resumen."} />
      </div>
    );
  }

  const { data } = result;

  return (
    <div className="page-grid page-grid-dashboard">
      <section className="hero-card panel">
        <div>
          <p className="eyebrow">Resumen administrativo</p>
          <h2 className="hero-title">{data.heroTitle}</h2>
          <p className="hero-subtitle">{data.heroSubtitle}</p>
        </div>

        <div className="hero-grid">
          <div className="hero-focus">
            <span className="hero-focus-label">Siguiente accion administrativa</span>
            <strong>{data.nextAction}</strong>
            <p>{data.nextActionDetail}</p>
          </div>

          <div className="hero-stats">
            <div>
              <span>Capital comprometido</span>
              <strong>{data.cashCommitted}</strong>
            </div>
            <div>
              <span>Proximo compromiso</span>
              <strong>{data.nextPaymentLabel}</strong>
            </div>
            <div>
              <span>Estado del portafolio</span>
              <strong>{data.onTrackRatio}</strong>
            </div>
          </div>
        </div>

        <div className="hero-footer">
          <StatusBadge tone="success">Informacion actual</StatusBadge>
          <p className="muted-text">Aqui ves el estado real de tus compras, tareas pendientes y compromisos.</p>
        </div>
      </section>

      <section className="metrics-grid">
        {data.summaryCards.map((card) => (
          <MetricCard key={card.label} card={card} />
        ))}
      </section>

      <section className="panel content-panel">
        <SectionHeader
          eyebrow="Agenda"
          title="Compras y fechas a revisar"
          description="Fechas relevantes para pagos, confirmaciones y control administrativo de las ordenes."
        />

        <div className="milestone-list">
          {data.upcomingMilestones.length > 0 ? (
            data.upcomingMilestones.map((milestone) => (
              <article key={milestone.id} className="milestone-item">
                <div>
                  <p className="milestone-code">{milestone.orderCode}</p>
                  <strong>{milestone.label}</strong>
                </div>
                <div className="milestone-meta">
                  <span>{formatDate(milestone.date)}</span>
                  <StatusBadge
                    tone={
                      milestone.status === "blocked"
                        ? "critical"
                        : milestone.status === "attention"
                          ? "warning"
                          : "success"
                    }
                  >
                    {sentenceFromMilestoneStatus(milestone.status)}
                  </StatusBadge>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-inline-state">Todavia no hay hitos activos por revisar.</div>
          )}
        </div>
      </section>

      <section className="panel content-panel">
        <SectionHeader
          eyebrow="Control"
          title="Puntos que afectan costo o cierre administrativo"
          description="La prioridad no es solo alertar, sino mantener cantidades, costos y documentos bajo control."
        />

        <div className="exception-table">
          {data.exceptions.length > 0 ? (
            data.exceptions.map((item) => (
              <article key={item.id} className="exception-row">
                <div>
                  <p className="milestone-code">{item.orderCode}</p>
                  <strong>{item.title}</strong>
                  <p className="muted-text">{item.detail}</p>
                </div>
                <div className="exception-meta">
                  <StatusBadge
                    tone={
                      item.severity === "high"
                        ? "critical"
                        : item.severity === "medium"
                          ? "warning"
                          : "info"
                    }
                  >
                    {sentenceFromSeverity(item.severity)}
                  </StatusBadge>
                  <span className="owner-label">{item.owner}</span>
                </div>
              </article>
            ))
          ) : (
            <div className="empty-inline-state">No hay alertas administrativas abiertas en este momento.</div>
          )}
        </div>
      </section>
    </div>
  );
}
