import { useEffect, useState } from "react";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import { getErrorMessage, getImportOrders } from "../lib/api";
import { formatCurrency, formatDate, sentenceFromPaymentStatus, sentenceFromRiskLevel, sentenceFromStatus } from "../lib/formatters";
import type { ApiResult, ImportOrder } from "../lib/types";

function summarizeSuppliers(order: ImportOrder) {
  const uniqueNames = [...new Set(order.supplierGroups.map((group) => group.supplierName.trim()).filter(Boolean))];

  if (uniqueNames.length === 0) {
    return "Sin proveedor";
  }

  if (uniqueNames.length === 1) {
    return uniqueNames[0];
  }

  if (uniqueNames.length === 2) {
    return `${uniqueNames[0]} + ${uniqueNames[1]}`;
  }

  return `${uniqueNames[0]} + ${uniqueNames.length - 1} mas`;
}

function averageUnitCost(totalCost: number, totalUnits: number) {
  if (totalUnits <= 0) {
    return 0;
  }

  return totalCost / totalUnits;
}

function mostUsedIncoterm(orders: ImportOrder[]) {
  const counts = orders.reduce<Record<string, number>>((summary, order) => {
    summary[order.incoterm] = (summary[order.incoterm] ?? 0) + 1;
    return summary;
  }, {});

  const [incoterm] = Object.entries(counts).sort((left, right) => right[1] - left[1])[0] ?? [];
  return incoterm ?? "Sin datos";
}

function riskTone(riskLevel: ImportOrder["riskLevel"]) {
  switch (riskLevel) {
    case "high":
      return "critical" as const;
    case "medium":
      return "warning" as const;
    default:
      return "success" as const;
  }
}

export function LandedCostPage() {
  const [result, setResult] = useState<ApiResult<ImportOrder[]> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadOrders() {
      try {
        const response = await getImportOrders();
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

    void loadOrders();

    return () => {
      mounted = false;
    };
  }, []);

  if (!result && !errorMessage) {
    return <div className="panel loading-state">Cargando resumen de costos...</div>;
  }

  const orders = result?.data ?? [];
  const totalCost = orders.reduce((summary, order) => summary + order.totalCost, 0);
  const totalUnits = orders.reduce((summary, order) => summary + order.totalUnits, 0);
  const averageObservedCost = averageUnitCost(totalCost, totalUnits);
  const ordersWithPendingPayment = orders.filter((order) => order.pendingPayment > 0).length;

  return (
    <div className="page-stack">
      <section className="panel cost-hero">
        <SectionHeader
          eyebrow="Costo importado"
          title="Centro administrativo de costos con ordenes reales"
          description="Este modulo resume los costos observados a partir de las ordenes registradas, sin escenarios de ejemplo."
        />

        <div className="toolbar-row">
          <StatusBadge tone={result ? "success" : "warning"}>{result ? "Informacion actual" : "revisar estado"}</StatusBadge>
          <p className="muted-text">Los valores mostrados se calculan con cantidades, pagos y costos ya registrados en tus ordenes.</p>
        </div>

        {errorMessage ? <FeedbackBanner tone="error" message={errorMessage} /> : null}

        <div className="cost-summary-strip">
          <div>
            <span>Costo unitario promedio observado</span>
            <strong>{formatCurrency(averageObservedCost)}</strong>
          </div>
          <div>
            <span>Capital total registrado</span>
            <strong>{formatCurrency(totalCost)}</strong>
          </div>
          <div>
            <span>Incoterm mas usado</span>
            <strong>{mostUsedIncoterm(orders)}</strong>
          </div>
          <div>
            <span>Ordenes con saldo pendiente</span>
            <strong>{ordersWithPendingPayment}</strong>
          </div>
        </div>
      </section>

      <section className="cost-grid">
        {orders.length > 0 ? (
          orders.map((order) => (
            <article key={order.id} className="panel cost-card">
              <div className="cost-card-header">
                <div>
                  <p className="eyebrow">{order.incoterm}</p>
                  <h3>{order.code}</h3>
                  <p className="muted-text">{summarizeSuppliers(order)}</p>
                </div>

                <div className="button-cluster">
                  <StatusBadge tone={riskTone(order.riskLevel)}>riesgo {sentenceFromRiskLevel(order.riskLevel)}</StatusBadge>
                  <StatusBadge tone={order.pendingPayment > 0 ? "warning" : "success"}>
                    {sentenceFromPaymentStatus(order.paymentStatus)}
                  </StatusBadge>
                </div>
              </div>

              <div className="cost-breakdown">
                <div>
                  <span>Costo total</span>
                  <strong>{formatCurrency(order.totalCost)}</strong>
                </div>
                <div>
                  <span>Costo unitario</span>
                  <strong>{formatCurrency(averageUnitCost(order.totalCost, order.totalUnits))}</strong>
                </div>
                <div>
                  <span>Unidades</span>
                  <strong>{order.totalUnits.toLocaleString("es-CO")} uds</strong>
                </div>
                <div>
                  <span>Saldo pendiente</span>
                  <strong>{formatCurrency(order.pendingPayment)}</strong>
                </div>
              </div>

              <div className="cost-card-footer">
                <div>
                  <span>Ruta</span>
                  <strong>{order.originPort} {"->"} {order.destinationPort}</strong>
                </div>
                <div>
                  <span>ETA</span>
                  <strong>{formatDate(order.etaDate)}</strong>
                </div>
                <div>
                  <span>Estado</span>
                  <strong>{sentenceFromStatus(order.status)}</strong>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="panel empty-inline-state">
            Todavia no hay ordenes registradas para calcular costos.
          </div>
        )}
      </section>
    </div>
  );
}
