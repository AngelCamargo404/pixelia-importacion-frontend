import { useEffect, useState } from "react";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { MetricCard } from "../components/MetricCard";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import { getErrorMessage, getReportsOverview } from "../lib/api";
import { formatCurrency, formatDate } from "../lib/formatters";
import type { ApiResult, ReportsOverview } from "../lib/types";

function supplierTone(totalPaid: number, pendingPayment: number) {
  if (pendingPayment === 0) {
    return "success" as const;
  }

  if (totalPaid > 0) {
    return "info" as const;
  }

  return "warning" as const;
}

export function ReportsPage() {
  const [result, setResult] = useState<ApiResult<ReportsOverview> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadReports() {
      try {
        const response = await getReportsOverview();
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

    void loadReports();

    return () => {
      mounted = false;
    };
  }, []);

  if (!result && !errorMessage) {
    return <div className="panel loading-state">Cargando reportes administrativos...</div>;
  }

  if (!result) {
    return (
      <div className="panel">
        <FeedbackBanner tone="error" message={errorMessage ?? "No fue posible cargar los reportes."} />
      </div>
    );
  }

  const { data } = result;

  return (
    <div className="page-stack">
      <section className="panel content-panel">
        <SectionHeader
          eyebrow="Reportes"
          title="Radiografia administrativa de compra"
          description="Cruza proveedores, referencias, costo unitario y pagos programados desde las ordenes ya registradas."
        />

        <div className="toolbar-row">
          <StatusBadge tone="success">Resumen actualizado</StatusBadge>
          <p className="muted-text">Los montos se derivan automaticamente desde abastecimiento y pagos, no se capturan aparte.</p>
        </div>
      </section>

      <section className="metrics-grid">
        {data.summaryCards.map((card) => (
          <MetricCard key={card.label} card={card} />
        ))}
      </section>

      <div className="report-grid">
        <section className="panel reports-panel">
          <SectionHeader
            eyebrow="Proveedores"
            title="Ranking por capital comprado"
            description="Concentra monto, unidades, pagos y costo unitario promedio por proveedor involucrado en las ordenes activas."
          />

          <div className="report-list">
            {data.supplierReports.length > 0 ? (
              data.supplierReports.map((supplier) => (
                <article key={`${supplier.supplierId ?? supplier.supplierName}`} className="report-row">
                  <div className="report-row-main">
                    <p className="milestone-code">{supplier.ordersCount} orden(es)</p>
                    <strong>{supplier.supplierName}</strong>
                    <p className="muted-text">
                      {supplier.productsCount} producto(s) distintos | {supplier.totalUnits.toLocaleString("es-CO")} uds
                    </p>
                  </div>

                  <div className="report-row-metrics">
                    <div>
                      <span>Total comprado</span>
                      <strong>{formatCurrency(supplier.totalCost)}</strong>
                    </div>
                    <div>
                      <span>Pagado / pendiente</span>
                      <strong>
                        {formatCurrency(supplier.totalPaid)} / {formatCurrency(supplier.pendingPayment)}
                      </strong>
                    </div>
                    <div>
                      <span>Costo unitario prom.</span>
                      <strong>{formatCurrency(supplier.averageUnitCost)}</strong>
                    </div>
                    <StatusBadge tone={supplierTone(supplier.totalPaid, supplier.pendingPayment)}>
                      {supplier.pendingPayment === 0 ? "cubierto" : supplier.totalPaid > 0 ? "parcial" : "pendiente"}
                    </StatusBadge>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-inline-state">Todavia no hay ordenes activas para construir el ranking de proveedores.</div>
            )}
          </div>
        </section>

        <section className="panel reports-panel">
          <SectionHeader
            eyebrow="Productos"
            title="Referencias con mayor inversion"
            description="Mide cuales referencias consumen mas capital y con que mezcla de proveedores se estan comprando."
          />

          <div className="report-list">
            {data.productReports.length > 0 ? (
              data.productReports.map((product) => (
                <article key={`${product.productId ?? product.sku}`} className="report-row">
                  <div className="report-row-main">
                    <p className="milestone-code">{product.sku}</p>
                    <strong>{product.name}</strong>
                    <p className="muted-text">
                      {product.category} | {product.ordersCount} orden(es) | {product.totalUnits.toLocaleString("es-CO")} uds
                    </p>
                  </div>

                  <div className="report-row-metrics">
                    <div>
                      <span>Total comprado</span>
                      <strong>{formatCurrency(product.totalCost)}</strong>
                    </div>
                    <div>
                      <span>Costo unitario prom.</span>
                      <strong>{formatCurrency(product.averageUnitCost)}</strong>
                    </div>
                    <div>
                      <span>Proveedor sugerido</span>
                      <strong>{product.preferredSupplierName || "Sin sugerencia"}</strong>
                    </div>
                    <StatusBadge tone="neutral">{product.supplierNames.length} proveedor(es)</StatusBadge>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-inline-state">Aun no hay referencias compradas para consolidar costos reales.</div>
            )}
          </div>
        </section>
      </div>

      <section className="panel reports-panel">
        <SectionHeader
          eyebrow="Pagos"
          title="Pagos proximos a ejecutar"
          description="Visibilidad rapida de los movimientos de caja pendientes para no perder de vista vencimientos operativos."
        />

        {data.upcomingPayments.length > 0 ? (
          <div className="report-list">
            {data.upcomingPayments.map((payment) => (
              <article key={`${payment.orderCode}-${payment.label}-${payment.dueDate}`} className="report-row">
                <div className="report-row-main">
                  <p className="milestone-code">{payment.orderCode}</p>
                  <strong>{payment.label}</strong>
                  <p className="muted-text">{payment.supplierName}</p>
                </div>

                <div className="report-row-metrics">
                  <div>
                    <span>Vencimiento</span>
                    <strong>{formatDate(payment.dueDate)}</strong>
                  </div>
                  <div>
                    <span>Monto</span>
                    <strong>{formatCurrency(payment.amount)}</strong>
                  </div>
                  <StatusBadge tone="warning">programado</StatusBadge>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-inline-state">No hay pagos programados en las ordenes activas.</div>
        )}
      </section>
    </div>
  );
}
