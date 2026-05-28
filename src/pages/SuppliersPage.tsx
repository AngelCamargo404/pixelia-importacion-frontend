import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { SupplierForm, type SupplierFormValues } from "../components/forms/SupplierForm";
import { InfoLabel } from "../components/InfoTooltip";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import {
  createSupplier,
  deleteSupplier,
  getAlibabaAuthorizeUrl,
  getAlibabaIntegrationOverview,
  getErrorMessage,
  getSuppliers,
  testAlibabaConnection,
  updateSupplier,
} from "../lib/api";
import { formatCurrency, sentenceFromSupplierStatus } from "../lib/formatters";
import type {
  AlibabaConnectionStatus,
  AlibabaIntegrationOverview,
  ApiResult,
  Supplier,
  SupplierPayload,
} from "../lib/types";

const emptySupplierForm: SupplierFormValues = {
  name: "",
  country: "China",
  status: "new",
  leadTimeDays: "30",
  minimumOrderValue: "0",
  unitPriceSample: "0",
  tradeAssurance: false,
  tags: "",
  notes: "",
};

function buildSupplierPayload(values: SupplierFormValues): SupplierPayload {
  return {
    name: values.name.trim(),
    country: values.country.trim(),
    status: values.status,
    leadTimeDays: Number(values.leadTimeDays),
    minimumOrderValue: Number(values.minimumOrderValue),
    unitPriceSample: Number(values.unitPriceSample),
    tradeAssurance: values.tradeAssurance,
    tags: values.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    notes: values.notes.trim(),
  };
}

function buildSupplierFormValues(supplier: Supplier): SupplierFormValues {
  return {
    name: supplier.name,
    country: supplier.country,
    status: supplier.status,
    leadTimeDays: String(supplier.leadTimeDays),
    minimumOrderValue: String(supplier.minimumOrderValue),
    unitPriceSample: String(supplier.unitPriceSample),
    tradeAssurance: supplier.tradeAssurance,
    tags: supplier.tags.join(", "),
    notes: supplier.notes,
  };
}

function toneFromOpportunityStatus(status: AlibabaIntegrationOverview["opportunities"][number]["status"]) {
  switch (status) {
    case "ready-now":
      return "success";
    case "oauth-required":
      return "warning";
    default:
      return "info";
  }
}

function sentenceFromOpportunityStatus(status: AlibabaIntegrationOverview["opportunities"][number]["status"]) {
  switch (status) {
    case "ready-now":
      return "disponible ahora";
    case "oauth-required":
      return "requiere conexion";
    default:
      return "siguiente etapa";
  }
}

function sentenceFromMissingConfiguration(item: string) {
  switch (item) {
    case "MONGODB_URI":
      return "Base de datos MongoDB";
    case "ALIBABA_APP_KEY":
      return "Clave de acceso de Alibaba";
    case "ALIBABA_APP_SECRET":
      return "Secreto de aplicacion de Alibaba";
    case "ALIBABA_CREDENTIAL_ENCRYPTION_KEY":
      return "Clave de cifrado interna";
    default:
      return "Dato interno pendiente";
  }
}

function sentenceFromOpportunityModule(module: AlibabaIntegrationOverview["opportunities"][number]["module"]) {
  switch (module) {
    case "suppliers":
      return "Proveedores";
    case "products":
      return "Productos";
    case "import-orders":
      return "Ordenes";
    default:
      return "Reportes";
  }
}

function formatAlibabaDate(value: string | null) {
  if (!value) {
    return "Pendiente";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "Pendiente";
  }

  return parsed.toLocaleString("es-VE", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function toneFromAlibabaConnection(connection: AlibabaConnectionStatus) {
  switch (connection.state) {
    case "connected":
      return "success" as const;
    case "expiring_soon":
    case "not_connected":
      return "warning" as const;
    default:
      return "critical" as const;
  }
}

function sentenceFromAlibabaConnection(connection: AlibabaConnectionStatus) {
  switch (connection.state) {
    case "connected":
      return "conectada";
    case "expiring_soon":
      return "por vencer";
    case "expired":
      return "vencida";
    case "reconnect_required":
      return "requiere reconexion";
    case "error":
      return "con observaciones";
    default:
      return connection.canAuthorize ? "lista para conectar" : "pendiente de configurar";
  }
}

function sentenceFromAlibabaNextStep(connection: AlibabaConnectionStatus, overview: AlibabaIntegrationOverview) {
  if (overview.missingConfiguration.length > 0) {
    return "Completar preparacion interna";
  }

  if (!connection.connected) {
    return connection.canAuthorize ? "Autorizar la cuenta compradora" : "Revisar configuracion";
  }

  if (connection.needsReconnect) {
    return "Volver a conectar la cuenta";
  }

  return "Avanzar a la Fase 1 del roadmap";
}

function messageFromAlibabaCallback(outcome: string, reason: string | null) {
  if (outcome === "connected") {
    return {
      message: "La cuenta de Alibaba quedo conectada y validada correctamente.",
      tone: "success" as const,
    };
  }

  if (outcome === "warning") {
    return {
      message:
        reason === "connectivity_failed"
          ? "La autorizacion se guardo, pero la prueba de conectividad devolvio observaciones. Revisa el estado antes de seguir."
          : "La conexion con Alibaba quedo con observaciones y conviene revisarla.",
      tone: "info" as const,
    };
  }

  switch (reason) {
    case "authorization_denied":
      return {
        message: "Alibaba no confirmo la autorizacion de la cuenta. Puedes intentarlo nuevamente cuando quieras.",
        tone: "error" as const,
      };
    case "provider_unreachable":
      return {
        message: "No pudimos contactar a Alibaba para cerrar la autorizacion. Intenta de nuevo en unos minutos.",
        tone: "error" as const,
      };
    case "configuration_incomplete":
      return {
        message: "La app todavia no tiene toda la configuracion interna necesaria para guardar la conexion de Alibaba.",
        tone: "error" as const,
      };
    case "missing_code":
    case "missing_state":
    case "invalid_state":
      return {
        message: "La respuesta OAuth de Alibaba llego incompleta o no se pudo validar.",
        tone: "error" as const,
      };
    default:
      return {
        message: "No pudimos completar la conexion con Alibaba. Revisa el estado y vuelve a intentarlo.",
        tone: "error" as const,
      };
  }
}

export function SuppliersPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ApiResult<Supplier[]> | null>(null);
  const [alibabaResult, setAlibabaResult] = useState<ApiResult<AlibabaIntegrationOverview> | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alibabaBusy, setAlibabaBusy] = useState<"connecting" | "idle" | "testing">("idle");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const [formValues, setFormValues] = useState<SupplierFormValues>(emptySupplierForm);
  const deferredQuery = useDeferredValue(query);

  const canManage = user?.role === "admin" || user?.role === "operator";
  const canDelete = user?.role === "admin";
  const syncTone = feedback?.tone === "error" && !result ? "warning" : result ? "success" : "neutral";
  const syncLabel = feedback?.tone === "error" && !result ? "revisar estado" : result ? "informacion actual" : "cargando";

  async function loadSuppliers() {
    try {
      const [supplierResponse, alibabaOverview] = await Promise.all([getSuppliers(), getAlibabaIntegrationOverview()]);
      setResult(supplierResponse);
      setAlibabaResult(alibabaOverview);
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    void loadSuppliers();
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const outcome = searchParams.get("alibaba");

    if (!outcome) {
      return;
    }

    const callbackFeedback = messageFromAlibabaCallback(outcome, searchParams.get("alibabaReason"));
    setFeedback(callbackFeedback);

    const nextSearchParams = new URLSearchParams(location.search);
    nextSearchParams.delete("alibaba");
    nextSearchParams.delete("alibabaReason");

    void loadSuppliers();
    void navigate(
      {
        pathname: location.pathname,
        search: nextSearchParams.toString() ? `?${nextSearchParams.toString()}` : "",
      },
      { replace: true },
    );
  }, [location.pathname, location.search, navigate]);

  const suppliers = result?.data ?? [];
  const alibabaOverview = alibabaResult?.data ?? null;
  const alibabaConnection = alibabaOverview?.connection ?? null;
  const filteredSuppliers = useMemo(() => {
    const normalized = deferredQuery.toLowerCase().trim();
    if (!normalized) {
      return suppliers;
    }

    return suppliers.filter((supplier) => {
      return [supplier.name, supplier.country, supplier.status, supplier.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(normalized);
    });
  }, [deferredQuery, suppliers]);

  function openCreateForm() {
    setEditingId(null);
    setFormValues(emptySupplierForm);
    setFormOpen(true);
    setFeedback(null);
  }

  function openEditForm(supplier: Supplier) {
    setEditingId(supplier.id);
    setFormValues(buildSupplierFormValues(supplier));
    setFormOpen(true);
    setFeedback(null);
  }

  function closeForm() {
    setEditingId(null);
    setFormValues(emptySupplierForm);
    setFormOpen(false);
  }

  function handleFieldChange(field: keyof SupplierFormValues, value: string | boolean) {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = buildSupplierPayload(formValues);
      const savedSupplier = editingId ? await updateSupplier(editingId, payload) : await createSupplier(payload);

      setResult((current) => {
        const existing = current?.data ?? [];
        const nextData = editingId
          ? existing.map((supplier) => (supplier.id === editingId ? savedSupplier : supplier))
          : [savedSupplier, ...existing];

        return {
          data: nextData,
          source: "api",
        };
      });

      setFeedback({
        tone: "success",
        message: editingId ? "Proveedor actualizado correctamente." : "Proveedor creado correctamente.",
      });
      closeForm();
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Esta accion eliminara el proveedor seleccionado. Deseas continuar?")) {
      return;
    }

    setFeedback(null);

    try {
      await deleteSupplier(id);
      setResult((current) => ({
        data: (current?.data ?? []).filter((supplier) => supplier.id !== id),
        source: "api",
      }));
      setFeedback({ tone: "success", message: "Proveedor eliminado correctamente." });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  async function handleAlibabaConnect() {
    setAlibabaBusy("connecting");
    setFeedback(null);

    try {
      const currentPath = `${location.pathname}${location.search}`;
      const { authUrl } = await getAlibabaAuthorizeUrl(currentPath);
      window.location.assign(authUrl);
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
      setAlibabaBusy("idle");
    }
  }

  async function handleAlibabaConnectivityTest() {
    setAlibabaBusy("testing");
    setFeedback(null);

    try {
      const connection = await testAlibabaConnection();
      setAlibabaResult((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          data: {
            ...current.data,
            connection,
          },
        };
      });

      setFeedback({
        tone: connection.connected ? "success" : "error",
        message: connection.connected
          ? "La conexion con Alibaba respondio correctamente."
          : connection.lastError ?? "La prueba de conectividad devolvio observaciones.",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setAlibabaBusy("idle");
    }
  }

  return (
    <div className="page-stack">
      <section className="panel content-panel">
        <SectionHeader
          eyebrow="Abastecimiento"
          title="Comparador de proveedores"
          description="La decision no debe depender solo del precio. El comparador pone tiempo de entrega, monto minimo de pedido, seguridad comercial y notas en la misma vista."
        />

        <div className="toolbar-row">
          <input
            className="search-input"
            type="search"
            placeholder="Buscar proveedor, tag o estado"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <StatusBadge tone={syncTone}>{syncLabel}</StatusBadge>
          {canManage ? (
            <button type="button" className="primary-button" onClick={openCreateForm}>
              Nuevo proveedor
            </button>
          ) : null}
        </div>

        {feedback ? <FeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}

        {formOpen && canManage ? (
          <div className="panel entity-form-panel">
            <SupplierForm
              mode={editingId ? "edit" : "create"}
              pending={saving}
              values={formValues}
              onFieldChange={handleFieldChange}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          </div>
        ) : null}
      </section>

      {alibabaOverview && alibabaConnection ? (
        <section className="panel">
          <SectionHeader
            eyebrow="Alibaba"
            title="Fase 0 de integracion"
            description="Esta capa cierra OAuth real, guarda la conexion de forma segura y deja una prueba basica de conectividad lista antes de entrar a sincronizacion de datos."
          />

          <div className="toolbar-row">
            <div className="button-cluster">
              <StatusBadge tone={toneFromAlibabaConnection(alibabaConnection)}>
                {sentenceFromAlibabaConnection(alibabaConnection)}
              </StatusBadge>
              <StatusBadge tone={alibabaResult?.source === "api" ? "success" : "warning"}>
                {alibabaResult?.source === "api" ? "avance actual" : "vista previa"}
              </StatusBadge>
            </div>

            <div className="button-cluster">
              {canManage && alibabaConnection.state !== "not_connected" ? (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleAlibabaConnectivityTest}
                  disabled={alibabaBusy !== "idle"}
                >
                  {alibabaBusy === "testing" ? "Probando..." : "Probar conexion"}
                </button>
              ) : null}
              {canManage && alibabaConnection.canAuthorize ? (
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleAlibabaConnect}
                  disabled={alibabaBusy !== "idle"}
                >
                  {alibabaBusy === "connecting" ? "Abriendo Alibaba..." : alibabaConnection.connected ? "Reconectar cuenta" : "Conectar cuenta"}
                </button>
              ) : null}
            </div>
          </div>

          <div className="summary-kpi-strip">
            <div>
              <span>Canal de compra</span>
              <strong>Alibaba</strong>
            </div>
            <div>
              <span>Estado actual</span>
              <strong>{sentenceFromAlibabaConnection(alibabaConnection)}</strong>
            </div>
            <div>
              <span>Siguiente paso</span>
              <strong>{sentenceFromAlibabaNextStep(alibabaConnection, alibabaOverview)}</strong>
            </div>
          </div>

          <div className="summary-kpi-strip">
            <div>
              <span>Cuenta autorizada</span>
              <strong>{alibabaConnection.account ?? alibabaConnection.memberId ?? "Sin conectar"}</strong>
            </div>
            <div>
              <span>Token vigente hasta</span>
              <strong>{formatAlibabaDate(alibabaConnection.tokenExpiresAt)}</strong>
            </div>
            <div>
              <span>Ultima verificacion</span>
              <strong>{formatAlibabaDate(alibabaConnection.lastCheckedAt)}</strong>
            </div>
          </div>

          {alibabaConnection.lastError ? (
            <div className="detail-subsection">
              <FeedbackBanner tone="error" message={alibabaConnection.lastError} />
            </div>
          ) : null}

          {alibabaOverview.missingConfiguration.length > 0 ? (
            <div className="detail-subsection">
              <SectionHeader
                eyebrow="Checklist"
                title="Lo que falta para activarlo"
                description="Antes de dejar operativa la conexion por usuario, todavia falta completar estos puntos internos."
              />
              <div className="checklist-row">
                {alibabaOverview.missingConfiguration.map((item) => (
                  <span key={item} className="checklist-pill checklist-pill-missing">
                    {sentenceFromMissingConfiguration(item)}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="detail-subsection">
              <div className="checklist-row">
                <span className="checklist-pill checklist-pill-ready">
                  La base de OAuth, cifrado y refresh ya esta lista para seguir con las fases funcionales.
                </span>
              </div>
            </div>
          )}

          <div className="report-list">
            {alibabaOverview.opportunities.map((opportunity) => (
              <article key={opportunity.id} className="report-row">
                <div className="report-row-main">
                  <p className="milestone-code">{sentenceFromOpportunityModule(opportunity.module)}</p>
                  <strong>{opportunity.title}</strong>
                  <p className="muted-text">{opportunity.summary}</p>
                  <div className="tag-row">
                    {opportunity.outcomes.map((outcome) => (
                      <span key={outcome} className="tag-pill">
                        {outcome}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="report-row-metrics">
                  <div>
                    <span>Impacto</span>
                    <strong>{opportunity.impact === "high" ? "Alto" : "Medio"}</strong>
                  </div>
                  <StatusBadge tone={toneFromOpportunityStatus(opportunity.status)}>
                    {sentenceFromOpportunityStatus(opportunity.status)}
                  </StatusBadge>
                </div>
              </article>
            ))}
          </div>

          <div className="detail-subsection">
            {alibabaOverview.prerequisites.map((note) => (
              <p key={note} className="muted-text">
                {note}
              </p>
            ))}
            {alibabaOverview.notes.map((note) => (
              <p key={note} className="muted-text">
                {note}
              </p>
            ))}
          </div>
        </section>
      ) : null}

      <section className="supplier-grid">
        {filteredSuppliers.length > 0 ? (
          filteredSuppliers.map((supplier) => (
            <article key={supplier.id} className="panel supplier-card">
              <div className="supplier-card-header">
                <div>
                  <p className="eyebrow">{supplier.country}</p>
                  <h3>{supplier.name}</h3>
                </div>
                <StatusBadge
                  tone={
                    supplier.status === "approved"
                      ? "success"
                      : supplier.status === "review"
                        ? "warning"
                        : "info"
                  }
                >
                  {sentenceFromSupplierStatus(supplier.status)}
                </StatusBadge>
              </div>

              <div className="supplier-metrics">
                <div>
                  <span>Tiempo de entrega</span>
                  <strong>{supplier.leadTimeDays} dias</strong>
                </div>
                <div>
                  <InfoLabel
                    tooltip="Es el valor minimo en dolares que el proveedor exige para aceptar la orden. En algunos contextos se resume como MOQ, pero aqui se muestra con el nombre completo."
                    ariaLabel="Definicion de monto minimo de pedido en tarjeta de proveedor"
                  >
                    Monto minimo de pedido
                  </InfoLabel>
                  <strong>{formatCurrency(supplier.minimumOrderValue)}</strong>
                </div>
                <div>
                  <span>Precio muestra</span>
                  <strong>{formatCurrency(supplier.unitPriceSample)}</strong>
                </div>
              </div>

              <div className="tag-row">
                {supplier.tags.map((tag) => (
                  <span key={tag} className="tag-pill">
                    {tag}
                  </span>
                ))}
              </div>

              <p className="muted-text supplier-notes">{supplier.notes}</p>

              <div className="supplier-card-footer">
                <span className="muted-text">
                  {supplier.tradeAssurance ? "Compra protegida activa" : "Compra protegida no disponible"}
                </span>
                <div className="button-cluster">
                  {canManage ? (
                    <button type="button" className="secondary-button" onClick={() => openEditForm(supplier)}>
                      Editar
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button type="button" className="ghost-button" onClick={() => handleDelete(supplier.id)}>
                      Eliminar
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="panel empty-inline-state">
            {suppliers.length === 0
              ? "No hay proveedores registrados todavia."
              : "No hay proveedores que coincidan con la busqueda actual."}
          </div>
        )}
      </section>
    </div>
  );
}
