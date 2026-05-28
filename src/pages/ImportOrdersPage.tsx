import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { FeedbackBanner } from "../components/FeedbackBanner";
import {
  ImportOrderForm,
  type EditablePayment,
  type EditableOrderItem,
  type EditableSupplierGroup,
  type ImportOrderFormValues,
} from "../components/forms/ImportOrderForm";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import {
  createImportOrder,
  deleteImportOrder,
  getErrorMessage,
  getImportOrders,
  getProducts,
  getSuppliers,
  updateImportOrder,
} from "../lib/api";
import { formatCurrency, formatDate, sentenceFromPaymentStatus, sentenceFromRiskLevel, sentenceFromStatus } from "../lib/formatters";
import type { ApiResult, ImportOrder, ImportOrderPayload, Product, StatusTone, Supplier } from "../lib/types";

function createDraftId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptyOrderItem(): EditableOrderItem {
  return {
    productId: "",
    sku: "",
    description: "",
    quantity: "1",
    unitPrice: "0",
  };
}

function createEmptySupplierGroup(): EditableSupplierGroup {
  return {
    supplierId: "",
    supplierName: "",
    items: [createEmptyOrderItem()],
  };
}

function createEmptyPayment(): EditablePayment {
  return {
    id: createDraftId("pay"),
    label: "",
    amount: "0",
    dueDate: "",
    status: "scheduled",
    paidDate: "",
    notes: "",
  };
}

function createEmptyImportOrderForm(): ImportOrderFormValues {
  return {
    code: "",
    status: "negotiation",
    riskLevel: "medium",
    incoterm: "FOB",
    originPort: "Yantian",
    destinationPort: "Cartagena",
    cargoReadyDate: "",
    etaDate: "",
    missingDocuments: "",
    payments: [],
    supplierGroups: [createEmptySupplierGroup()],
  };
}

function summarizeSupplierNames(names: string[]) {
  const uniqueNames = [...new Set(names.map((name) => name.trim()).filter(Boolean))];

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

function calculateItemsSummary(items: Array<{ quantity: number; unitPrice: number }>) {
  return items.reduce(
    (totals, item) => ({
      totalUnits: totals.totalUnits + item.quantity,
      totalCost: totals.totalCost + item.quantity * item.unitPrice,
    }),
    { totalUnits: 0, totalCost: 0 },
  );
}

function toneFromPaymentStatus(status: ImportOrder["paymentStatus"]): StatusTone {
  switch (status) {
    case "paid":
      return "success";
    case "partial":
      return "info";
    default:
      return "warning";
  }
}

function buildImportOrderForm(order: ImportOrder): ImportOrderFormValues {
  const supplierGroups = order.supplierGroups.length > 0
    ? order.supplierGroups
    : [
        {
          supplierId: order.supplierId,
          supplierName: order.supplierName,
          items: order.items,
        },
      ];

  return {
    code: order.code,
    status: order.status,
    riskLevel: order.riskLevel,
    incoterm: order.incoterm,
    originPort: order.originPort,
    destinationPort: order.destinationPort,
    cargoReadyDate: order.cargoReadyDate.slice(0, 10),
    etaDate: order.etaDate.slice(0, 10),
    missingDocuments: order.missingDocuments.join(", "),
    payments: order.payments.map((payment) => ({
      id: payment.id,
      label: payment.label,
      amount: String(payment.amount),
      dueDate: payment.dueDate.slice(0, 10),
      status: payment.status,
      paidDate: payment.paidDate?.slice(0, 10) ?? "",
      notes: payment.notes,
    })),
    supplierGroups: supplierGroups.map((group) => ({
      supplierId: group.supplierId ?? "",
      supplierName: group.supplierName,
      items: group.items.map((item) => ({
        productId: item.productId ?? "",
        sku: item.sku,
        description: item.description,
        quantity: String(item.quantity),
        unitPrice: String(item.unitPrice),
      })),
    })),
  };
}

function buildImportOrderPayload(values: ImportOrderFormValues): ImportOrderPayload {
  return {
    code: values.code.trim(),
    supplierGroups: values.supplierGroups.map((group) => ({
      supplierId: group.supplierId ? group.supplierId : null,
      supplierName: group.supplierId ? undefined : group.supplierName.trim(),
      items: group.items.map((item) => ({
        productId: item.productId ? item.productId : null,
        sku: item.sku.trim(),
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      })),
    })),
    status: values.status,
    riskLevel: values.riskLevel,
    incoterm: values.incoterm.trim(),
    originPort: values.originPort.trim(),
    destinationPort: values.destinationPort.trim(),
    cargoReadyDate: values.cargoReadyDate,
    etaDate: values.etaDate,
    payments: values.payments.map((payment) => ({
      id: payment.id,
      label: payment.label.trim(),
      amount: Number(payment.amount),
      dueDate: payment.dueDate,
      status: payment.status,
      paidDate: payment.status === "paid" && payment.paidDate ? payment.paidDate : null,
      notes: payment.notes.trim(),
    })),
    missingDocuments: values.missingDocuments
      .split(",")
      .map((document) => document.trim())
      .filter(Boolean),
  };
}

export function ImportOrdersPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResult<ImportOrder[]> | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<ImportOrderFormValues>(createEmptyImportOrderForm());
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const deferredQuery = useDeferredValue(query);

  const canManage = user?.role === "admin" || user?.role === "operator";
  const canDelete = user?.role === "admin";
  const syncTone = feedback?.tone === "error" && !result ? "warning" : result ? "success" : "neutral";
  const syncLabel = feedback?.tone === "error" && !result ? "revisar estado" : result ? "informacion actual" : "cargando";

  async function loadData() {
    try {
      const [orderResponse, supplierResponse, productResponse] = await Promise.all([
        getImportOrders(),
        getSuppliers(),
        getProducts(),
      ]);
      setResult(orderResponse);
      setSuppliers(supplierResponse.data);
      setProducts(productResponse.data);
      setSelectedId((current) => current ?? orderResponse.data[0]?.id ?? null);
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    if (!canManage || searchParams.get("mode") !== "create") {
      return;
    }

    setEditingCode(null);
    setFormValues(createEmptyImportOrderForm());
    setFormOpen(true);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("mode");
    setSearchParams(nextParams, { replace: true });
  }, [canManage, searchParams, setSearchParams]);

  const orders = result?.data ?? [];
  const filteredOrders = useMemo(() => {
    const normalized = deferredQuery.toLowerCase().trim();
    if (!normalized) {
      return orders;
    }

    return orders.filter((order) =>
      [
        order.code,
        order.supplierName,
        order.status,
        order.paymentStatus,
        order.incoterm,
        ...order.payments.map((payment) => payment.label),
        ...order.supplierGroups.map((group) => group.supplierName),
        ...order.items.map((item) => `${item.sku} ${item.description}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [deferredQuery, orders]);

  const selectedOrder = filteredOrders.find((order) => order.id === selectedId) ?? filteredOrders[0] ?? null;

  function openCreateForm() {
    setEditingCode(null);
    setFormValues(createEmptyImportOrderForm());
    setFormOpen(true);
    setFeedback(null);
  }

  function openEditForm(order: ImportOrder) {
    setEditingCode(order.code);
    setFormValues(buildImportOrderForm(order));
    setFormOpen(true);
    setFeedback(null);
  }

  function closeForm() {
    setEditingCode(null);
    setFormValues(createEmptyImportOrderForm());
    setFormOpen(false);
  }

  function handleFieldChange(field: keyof Omit<ImportOrderFormValues, "supplierGroups" | "payments">, value: string) {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function handlePaymentFieldChange(paymentIndex: number, field: keyof EditablePayment, value: string) {
    setFormValues((current) => ({
      ...current,
      payments: current.payments.map((payment, index) => {
        if (index !== paymentIndex) {
          return payment;
        }

        if (field === "status") {
          return {
            ...payment,
            status: value as EditablePayment["status"],
            paidDate: value === "paid" ? payment.paidDate : "",
          };
        }

        return {
          ...payment,
          [field]: value,
        };
      }),
    }));
  }

  function handleSupplierGroupFieldChange(
    groupIndex: number,
    field: keyof Omit<EditableSupplierGroup, "items">,
    value: string,
  ) {
    setFormValues((current) => ({
      ...current,
      supplierGroups: current.supplierGroups.map((group, index) => {
        if (index !== groupIndex) {
          return group;
        }

        if (field === "supplierId") {
          const linkedSupplier = suppliers.find((supplier) => supplier.id === value);

          return {
            ...group,
            supplierId: value,
            supplierName: linkedSupplier?.name ?? (value ? group.supplierName : ""),
          };
        }

        return {
          ...group,
          [field]: value,
        };
      }),
    }));
  }

  function handleSupplierItemChange(
    groupIndex: number,
    itemIndex: number,
    field: keyof EditableOrderItem,
    value: string,
  ) {
    setFormValues((current) => ({
      ...current,
      supplierGroups: current.supplierGroups.map((group, index) => {
        if (index !== groupIndex) {
          return group;
        }

        const nextItems = group.items.map((item, currentItemIndex) => {
          if (currentItemIndex !== itemIndex) {
            return item;
          }

          if (field === "productId") {
            const selectedProduct = products.find((product) => product.id === value);

            return {
              ...item,
              productId: value,
              sku: selectedProduct?.sku ?? item.sku,
              description: selectedProduct?.name ?? item.description,
              unitPrice: selectedProduct ? String(selectedProduct.defaultUnitCost) : item.unitPrice,
            };
          }

          return { ...item, [field]: value };
        });

        if (field === "productId") {
          const selectedProduct = products.find((product) => product.id === value);

          if (selectedProduct && !group.supplierId && !group.supplierName && selectedProduct.preferredSupplierId) {
            return {
              ...group,
              supplierId: selectedProduct.preferredSupplierId,
              supplierName: selectedProduct.preferredSupplierName,
              items: nextItems,
            };
          }

          if (selectedProduct && !group.supplierId && !group.supplierName && selectedProduct.preferredSupplierName) {
            return {
              ...group,
              supplierName: selectedProduct.preferredSupplierName,
              items: nextItems,
            };
          }
        }

        return {
          ...group,
          items: nextItems,
        };
      }),
    }));
  }

  function handleAddSupplierGroup() {
    setFormValues((current) => ({
      ...current,
      supplierGroups: [...current.supplierGroups, createEmptySupplierGroup()],
    }));
  }

  function handleRemoveSupplierGroup(groupIndex: number) {
    setFormValues((current) => ({
      ...current,
      supplierGroups: current.supplierGroups.filter((_, index) => index !== groupIndex),
    }));
  }

  function handleAddSupplierItem(groupIndex: number) {
    setFormValues((current) => ({
      ...current,
      supplierGroups: current.supplierGroups.map((group, index) =>
        index === groupIndex
          ? {
              ...group,
              items: [...group.items, createEmptyOrderItem()],
            }
          : group,
      ),
    }));
  }

  function handleRemoveSupplierItem(groupIndex: number, itemIndex: number) {
    setFormValues((current) => ({
      ...current,
      supplierGroups: current.supplierGroups.map((group, index) =>
        index === groupIndex
          ? {
              ...group,
              items: group.items.filter((_, currentItemIndex) => currentItemIndex !== itemIndex),
            }
          : group,
      ),
    }));
  }

  function handleAddPayment() {
    setFormValues((current) => ({
      ...current,
      payments: [...current.payments, createEmptyPayment()],
    }));
  }

  function handleRemovePayment(paymentIndex: number) {
    setFormValues((current) => ({
      ...current,
      payments: current.payments.filter((_, index) => index !== paymentIndex),
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = buildImportOrderPayload(formValues);
      const savedOrder = editingCode ? await updateImportOrder(editingCode, payload) : await createImportOrder(payload);

      setResult((current) => {
        const existing = current?.data ?? [];
        const nextData = editingCode
          ? existing.map((order) => (order.code === editingCode ? savedOrder : order))
          : [savedOrder, ...existing];

        return {
          data: nextData,
          source: "api",
        };
      });

      setSelectedId(savedOrder.id);
      setFeedback({
        tone: "success",
        message: editingCode ? "Orden actualizada correctamente." : "Orden creada correctamente.",
      });
      closeForm();
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(code: string, id: string) {
    if (!window.confirm("Esta accion eliminara la orden seleccionada. Deseas continuar?")) {
      return;
    }

    try {
      await deleteImportOrder(code);
      setResult((current) => ({
        data: (current?.data ?? []).filter((order) => order.id !== id),
        source: "api",
      }));
      setSelectedId((current) => (current === id ? null : current));
      setFeedback({ tone: "success", message: "Orden eliminada correctamente." });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  return (
    <div className="orders-layout">
      <section className="panel orders-list-panel">
        <SectionHeader
          eyebrow="Ordenes"
          title="Portafolio activo de importaciones"
          description="Una vista administrativa para consolidar varios proveedores y multiples productos por importacion."
        />

        <div className="toolbar-row">
          <input
            className="search-input"
            type="search"
            placeholder="Buscar por codigo, proveedor, codigo de referencia o Incoterm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <StatusBadge tone={syncTone}>{syncLabel}</StatusBadge>
          {canManage ? (
            <button type="button" className="primary-button" onClick={openCreateForm}>
              Nueva orden
            </button>
          ) : null}
        </div>

        {feedback ? <FeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}

        <div className="orders-list">
          {filteredOrders.length > 0 ? (
            filteredOrders.map((order) => (
              <button
                key={order.id}
                type="button"
                className={selectedOrder?.id === order.id ? "order-card order-card-active" : "order-card"}
                onClick={() => setSelectedId(order.id)}
              >
                <div className="order-card-header">
                  <div>
                    <p className="milestone-code">{order.code}</p>
                    <strong>{summarizeSupplierNames(order.supplierGroups.map((group) => group.supplierName))}</strong>
                  </div>
                  <div className="button-cluster">
                    <StatusBadge tone={toneFromPaymentStatus(order.paymentStatus)}>
                      {sentenceFromPaymentStatus(order.paymentStatus)}
                    </StatusBadge>
                    <StatusBadge
                      tone={
                        order.riskLevel === "high"
                          ? "critical"
                          : order.riskLevel === "medium"
                            ? "warning"
                            : "success"
                      }
                    >
                      riesgo {sentenceFromRiskLevel(order.riskLevel)}
                    </StatusBadge>
                  </div>
                </div>

                <div className="order-card-body">
                  <span>{sentenceFromStatus(order.status)}</span>
                  <span>{order.supplierGroups.length} proveedor(es)</span>
                  <span>{order.totalUnits.toLocaleString("es-CO")} uds</span>
                  <span>{formatCurrency(order.totalCost)}</span>
                  <span>pendiente {formatCurrency(order.pendingPayment)}</span>
                </div>
              </button>
            ))
          ) : (
            <div className="empty-inline-state">
              {orders.length === 0
                ? "No hay ordenes registradas todavia."
                : "No hay ordenes que coincidan con la busqueda actual."}
            </div>
          )}
        </div>
      </section>

      <section className="panel order-detail-panel">
        {formOpen && canManage ? (
          <div className="entity-form-panel">
            <ImportOrderForm
              mode={editingCode ? "edit" : "create"}
              pending={saving}
              values={formValues}
              suppliers={suppliers}
              products={products}
              onFieldChange={handleFieldChange}
              onSupplierGroupFieldChange={handleSupplierGroupFieldChange}
              onSupplierItemChange={handleSupplierItemChange}
              onPaymentFieldChange={handlePaymentFieldChange}
              onAddSupplierGroup={handleAddSupplierGroup}
              onRemoveSupplierGroup={handleRemoveSupplierGroup}
              onAddSupplierItem={handleAddSupplierItem}
              onRemoveSupplierItem={handleRemoveSupplierItem}
              onAddPayment={handleAddPayment}
              onRemovePayment={handleRemovePayment}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          </div>
        ) : null}

        {selectedOrder ? (
          <>
            <div className="order-detail-header">
              <div>
                <p className="eyebrow">Detalle de orden</p>
                <h3>
                  {selectedOrder.code} | {summarizeSupplierNames(selectedOrder.supplierGroups.map((group) => group.supplierName))}
                </h3>
              </div>

              <div className="button-cluster">
                <StatusBadge tone="info">{sentenceFromStatus(selectedOrder.status)}</StatusBadge>
                <StatusBadge tone={toneFromPaymentStatus(selectedOrder.paymentStatus)}>
                  {sentenceFromPaymentStatus(selectedOrder.paymentStatus)}
                </StatusBadge>
                {canManage ? (
                  <button type="button" className="secondary-button" onClick={() => openEditForm(selectedOrder)}>
                    Editar orden
                  </button>
                ) : null}
                {canDelete ? (
                  <button type="button" className="ghost-button" onClick={() => handleDelete(selectedOrder.code, selectedOrder.id)}>
                    Eliminar
                  </button>
                ) : null}
              </div>
            </div>

            <div className="detail-grid">
              <div className="detail-block">
                <span>Proveedores</span>
                <strong>{selectedOrder.supplierGroups.length}</strong>
              </div>
              <div className="detail-block">
                <span>Ruta</span>
                <strong>
                  {selectedOrder.originPort} {"->"} {selectedOrder.destinationPort}
                </strong>
              </div>
              <div className="detail-block">
                <span>Cargo ready</span>
                <strong>{formatDate(selectedOrder.cargoReadyDate)}</strong>
              </div>
              <div className="detail-block">
                <span>ETA</span>
                <strong>{formatDate(selectedOrder.etaDate)}</strong>
              </div>
              <div className="detail-block">
                <span>Costo total</span>
                <strong>{formatCurrency(selectedOrder.totalCost)}</strong>
              </div>
              <div className="detail-block">
                <span>Pagado</span>
                <strong>{formatCurrency(selectedOrder.totalPaid)}</strong>
              </div>
              <div className="detail-block">
                <span>Saldo pendiente</span>
                <strong>{formatCurrency(selectedOrder.pendingPayment)}</strong>
              </div>
              <div className="detail-block">
                <span>Unidades</span>
                <strong>{selectedOrder.totalUnits.toLocaleString("es-CO")}</strong>
              </div>
            </div>

            <div className="detail-subsection">
              <SectionHeader
                eyebrow="Finanzas"
                title="Pagos y estado financiero"
                description="Registra anticipos y saldos sin mezclar la operacion de abastecimiento con el control de caja."
              />

              <div className="cost-summary-strip">
                <div>
                  <span>Pagos registrados</span>
                  <strong>{selectedOrder.payments.length}</strong>
                </div>
                <div>
                  <span>Total pagado</span>
                  <strong>{formatCurrency(selectedOrder.totalPaid)}</strong>
                </div>
                <div>
                  <span>Saldo pendiente</span>
                  <strong>{formatCurrency(selectedOrder.pendingPayment)}</strong>
                </div>
              </div>

              {selectedOrder.payments.length > 0 ? (
                <div className="payment-card-list">
                  {selectedOrder.payments.map((payment) => (
                    <article key={payment.id} className="payment-card">
                      <div className="payment-card-header">
                        <div>
                          <p className="milestone-code">{payment.label}</p>
                          <strong>{formatCurrency(payment.amount)}</strong>
                        </div>
                        <StatusBadge tone={payment.status === "paid" ? "success" : "warning"}>
                          {payment.status === "paid" ? "pagado" : "programado"}
                        </StatusBadge>
                      </div>

                      <div className="payment-meta-grid">
                        <div>
                          <span>Vencimiento</span>
                          <strong>{formatDate(payment.dueDate)}</strong>
                        </div>
                        <div>
                          <span>Fecha pagada</span>
                          <strong>{payment.paidDate ? formatDate(payment.paidDate) : "Pendiente"}</strong>
                        </div>
                      </div>

                      <p className="muted-text supplier-notes">{payment.notes || "Sin notas para este movimiento."}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty-inline-state">Esta orden aun no tiene pagos registrados.</div>
              )}
            </div>

            <div className="detail-subsection">
              <SectionHeader
                eyebrow="Checklist"
                title="Documentos pendientes"
                description="Los faltantes deben quedar visibles antes de comprometer pagos, salida o cierre administrativo."
              />
              <div className="checklist-row">
                {selectedOrder.missingDocuments.length > 0 ? (
                  selectedOrder.missingDocuments.map((document) => (
                    <span key={document} className="checklist-pill checklist-pill-missing">
                      {document}
                    </span>
                  ))
                ) : (
                  <span className="checklist-pill checklist-pill-ready">Checklist completo</span>
                )}
              </div>
            </div>

            <div className="detail-subsection">
              <SectionHeader
                eyebrow="Abastecimiento"
                title="Proveedores y productos involucrados"
                description="Cada importacion puede consolidar varios proveedores y multiples productos por proveedor."
              />

              <div className="line-items">
                {selectedOrder.supplierGroups.map((group, groupIndex) => {
                  const groupSummary = calculateItemsSummary(group.items);

                  return (
                    <article key={`${group.supplierName}-${groupIndex}`} className="supplier-group-card">
                      <div className="supplier-group-header">
                        <div>
                          <p className="milestone-code">Proveedor {groupIndex + 1}</p>
                          <strong>{group.supplierName}</strong>
                        </div>
                        <div className="supplier-group-summary">
                          <span>{group.items.length} producto(s)</span>
                          <span>{groupSummary.totalUnits.toLocaleString("es-CO")} uds</span>
                          <strong>{formatCurrency(groupSummary.totalCost)}</strong>
                        </div>
                      </div>

                      <div className="line-items nested-line-items">
                        {group.items.map((item) => (
                          <article key={`${group.supplierName}-${item.sku}`} className="line-item-row">
                            <div>
                              <p className="milestone-code">{item.sku}</p>
                              <strong>{item.description}</strong>
                            </div>
                            <div className="line-item-meta">
                              <span>{item.quantity.toLocaleString("es-CO")} uds</span>
                              <span>{formatCurrency(item.unitPrice)}</span>
                            </div>
                          </article>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="loading-state">
            {orders.length === 0
              ? "No hay ordenes registradas todavia."
              : "No hay ordenes que coincidan con la busqueda."}
          </div>
        )}
      </section>
    </div>
  );
}
