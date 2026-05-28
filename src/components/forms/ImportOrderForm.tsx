import type { ImportOrder, ImportOrderPayment, Product, Supplier } from "../../lib/types";

export type EditableOrderItem = {
  productId: string;
  sku: string;
  description: string;
  quantity: string;
  unitPrice: string;
};

export type EditableSupplierGroup = {
  supplierId: string;
  supplierName: string;
  items: EditableOrderItem[];
};

export type EditablePayment = {
  id: string;
  label: string;
  amount: string;
  dueDate: string;
  status: ImportOrderPayment["status"];
  paidDate: string;
  notes: string;
};

export type ImportOrderFormValues = {
  code: string;
  status: ImportOrder["status"];
  riskLevel: ImportOrder["riskLevel"];
  incoterm: string;
  originPort: string;
  destinationPort: string;
  cargoReadyDate: string;
  etaDate: string;
  missingDocuments: string;
  payments: EditablePayment[];
  supplierGroups: EditableSupplierGroup[];
};

type RootField = keyof Omit<ImportOrderFormValues, "supplierGroups" | "payments">;
type SupplierGroupField = keyof Omit<EditableSupplierGroup, "items">;

type ImportOrderFormProps = {
  mode: "create" | "edit";
  pending: boolean;
  values: ImportOrderFormValues;
  suppliers: Supplier[];
  products: Product[];
  onFieldChange: (field: RootField, value: string) => void;
  onSupplierGroupFieldChange: (groupIndex: number, field: SupplierGroupField, value: string) => void;
  onSupplierItemChange: (groupIndex: number, itemIndex: number, field: keyof EditableOrderItem, value: string) => void;
  onPaymentFieldChange: (paymentIndex: number, field: keyof EditablePayment, value: string) => void;
  onAddSupplierGroup: () => void;
  onRemoveSupplierGroup: (groupIndex: number) => void;
  onAddSupplierItem: (groupIndex: number) => void;
  onRemoveSupplierItem: (groupIndex: number, itemIndex: number) => void;
  onAddPayment: () => void;
  onRemovePayment: (paymentIndex: number) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
};

function formatUsd(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function parseNumeric(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ImportOrderForm({
  mode,
  pending,
  values,
  suppliers,
  products,
  onFieldChange,
  onSupplierGroupFieldChange,
  onSupplierItemChange,
  onPaymentFieldChange,
  onAddSupplierGroup,
  onRemoveSupplierGroup,
  onAddSupplierItem,
  onRemoveSupplierItem,
  onAddPayment,
  onRemovePayment,
  onSubmit,
  onCancel,
}: ImportOrderFormProps) {
  const orderTotals = values.supplierGroups.reduce(
    (summary, group) => {
      const groupTotals = group.items.reduce(
        (totals, item) => ({
          totalUnits: totals.totalUnits + parseNumeric(item.quantity),
          totalCost: totals.totalCost + parseNumeric(item.quantity) * parseNumeric(item.unitPrice),
        }),
        { totalUnits: 0, totalCost: 0 },
      );

      return {
        totalUnits: summary.totalUnits + groupTotals.totalUnits,
        totalCost: summary.totalCost + groupTotals.totalCost,
      };
    },
    { totalUnits: 0, totalCost: 0 },
  );

  const paymentSummary = values.payments.reduce(
    (summary, payment) => ({
      totalPaid: summary.totalPaid + (payment.status === "paid" ? parseNumeric(payment.amount) : 0),
      registeredPayments: summary.registeredPayments + 1,
    }),
    { totalPaid: 0, registeredPayments: 0 },
  );
  const pendingPayment = Math.max(orderTotals.totalCost - paymentSummary.totalPaid, 0);

  return (
    <form className="entity-form" onSubmit={onSubmit}>
      <div className="form-header-row">
        <div>
          <p className="eyebrow">Orden de importacion</p>
          <h3>{mode === "create" ? "Nueva orden" : "Editar orden"}</h3>
        </div>

        <div className="form-action-row">
          <button type="button" className="ghost-button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? "Guardando..." : mode === "create" ? "Crear orden" : "Guardar orden"}
          </button>
        </div>
      </div>

      <div className="summary-kpi-strip">
        <div>
          <span>Proveedores vinculados</span>
          <strong>{values.supplierGroups.length}</strong>
        </div>
        <div>
          <span>Unidades calculadas</span>
          <strong>{orderTotals.totalUnits.toLocaleString("es-CO")}</strong>
        </div>
        <div>
          <span>Costo mercancia calculado</span>
          <strong>{formatUsd(orderTotals.totalCost)}</strong>
        </div>
        <div>
          <span>Pagado</span>
          <strong>{formatUsd(paymentSummary.totalPaid)}</strong>
        </div>
        <div>
          <span>Saldo pendiente</span>
          <strong>{formatUsd(pendingPayment)}</strong>
        </div>
        <div>
          <span>Pagos registrados</span>
          <strong>{paymentSummary.registeredPayments}</strong>
        </div>
      </div>

      <div className="form-grid form-grid-two">
        <label className="field-group">
          <span>Codigo</span>
          <input value={values.code} onChange={(event) => onFieldChange("code", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Estado</span>
          <select value={values.status} onChange={(event) => onFieldChange("status", event.target.value)}>
            <option value="negotiation">negociacion</option>
            <option value="sampling">muestras</option>
            <option value="production">produccion</option>
            <option value="in_transit">en transito</option>
            <option value="customs">aduana</option>
            <option value="delivered">entregada</option>
          </select>
        </label>
        <label className="field-group">
          <span>Riesgo</span>
          <select value={values.riskLevel} onChange={(event) => onFieldChange("riskLevel", event.target.value)}>
            <option value="low">bajo</option>
            <option value="medium">medio</option>
            <option value="high">alto</option>
          </select>
        </label>
        <label className="field-group">
          <span>Incoterm</span>
          <input value={values.incoterm} onChange={(event) => onFieldChange("incoterm", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Puerto origen</span>
          <input value={values.originPort} onChange={(event) => onFieldChange("originPort", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Puerto destino</span>
          <input value={values.destinationPort} onChange={(event) => onFieldChange("destinationPort", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Fecha lista para embarcar</span>
          <input type="date" value={values.cargoReadyDate} onChange={(event) => onFieldChange("cargoReadyDate", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Llegada estimada</span>
          <input type="date" value={values.etaDate} onChange={(event) => onFieldChange("etaDate", event.target.value)} required />
        </label>
        <label className="field-group form-grid-full">
          <span>Documentos faltantes</span>
          <input
            value={values.missingDocuments}
            onChange={(event) => onFieldChange("missingDocuments", event.target.value)}
            placeholder="Factura comercial, Lista de empaque"
          />
        </label>
      </div>

      <div className="entity-items-block">
        <div className="subsection-inline-header">
          <div>
            <p className="eyebrow">Finanzas</p>
            <h4>Pagos parciales y compromisos</h4>
          </div>
          <button type="button" className="secondary-button" onClick={onAddPayment}>
            Agregar pago
          </button>
        </div>

        {values.payments.length > 0 ? (
          <div className="payments-editor">
            {values.payments.map((payment, paymentIndex) => (
              <div key={payment.id} className="payment-editor-row">
                <input
                  placeholder="Concepto"
                  value={payment.label}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "label", event.target.value)}
                  required
                />
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Monto"
                  value={payment.amount}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "amount", event.target.value)}
                  required
                />
                <input
                  type="date"
                  value={payment.dueDate}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "dueDate", event.target.value)}
                  required
                />
                <select
                  value={payment.status}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "status", event.target.value)}
                >
                  <option value="scheduled">programado</option>
                  <option value="paid">pagado</option>
                </select>
                <input
                  type="date"
                  value={payment.paidDate}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "paidDate", event.target.value)}
                  required={payment.status === "paid"}
                  disabled={payment.status !== "paid"}
                />
                <input
                  placeholder="Notas"
                  value={payment.notes}
                  onChange={(event) => onPaymentFieldChange(paymentIndex, "notes", event.target.value)}
                />
                <button type="button" className="ghost-button" onClick={() => onRemovePayment(paymentIndex)}>
                  Quitar
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-inline-state">
            Aun no hay pagos registrados. Puedes dejar la orden sin pagos o cargar anticipos y saldos desde ahora.
          </div>
        )}
      </div>

      <div className="entity-items-block">
        <div className="subsection-inline-header">
          <div>
            <p className="eyebrow">Abastecimiento</p>
            <h4>Proveedores y productos de la importacion</h4>
          </div>
          <button type="button" className="secondary-button" onClick={onAddSupplierGroup}>
            Agregar proveedor
          </button>
        </div>

        {values.supplierGroups.map((group, groupIndex) => {
          const groupTotals = group.items.reduce(
            (totals, item) => ({
              totalUnits: totals.totalUnits + parseNumeric(item.quantity),
              totalCost: totals.totalCost + parseNumeric(item.quantity) * parseNumeric(item.unitPrice),
            }),
            { totalUnits: 0, totalCost: 0 },
          );

          return (
            <article key={`${group.supplierName}-${groupIndex}`} className="supplier-group-editor">
              <div className="supplier-group-header">
                <div>
                  <p className="eyebrow">Proveedor {groupIndex + 1}</p>
                  <h4>{group.supplierName || "Proveedor por definir"}</h4>
                </div>

                <div className="button-cluster">
                  <div className="supplier-group-summary">
                    <span>{group.items.length} producto(s)</span>
                    <span>{groupTotals.totalUnits.toLocaleString("es-CO")} uds</span>
                    <strong>{formatUsd(groupTotals.totalCost)}</strong>
                  </div>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => onRemoveSupplierGroup(groupIndex)}
                    disabled={values.supplierGroups.length === 1}
                  >
                    Quitar proveedor
                  </button>
                </div>
              </div>

              <div className="form-grid form-grid-two">
                <label className="field-group">
                  <span>Proveedor vinculado</span>
                  <select
                    value={group.supplierId}
                    onChange={(event) => onSupplierGroupFieldChange(groupIndex, "supplierId", event.target.value)}
                  >
                    <option value="">Proveedor manual / no vinculado</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field-group">
                  <span>Nombre del proveedor</span>
                  <input
                    value={group.supplierName}
                    onChange={(event) => onSupplierGroupFieldChange(groupIndex, "supplierName", event.target.value)}
                    required={!group.supplierId}
                    disabled={Boolean(group.supplierId)}
                    placeholder={group.supplierId ? "Se sincroniza desde el proveedor vinculado" : "Nombre libre del proveedor"}
                  />
                </label>
              </div>

              <div className="subsection-inline-header">
                <div>
                  <p className="eyebrow">Productos</p>
                  <h4>Lineas del proveedor</h4>
                </div>
                <button type="button" className="secondary-button" onClick={() => onAddSupplierItem(groupIndex)}>
                  Agregar item
                </button>
              </div>

              <div className="items-editor">
                {group.items.map((item, itemIndex) => (
                  <div key={`${item.sku}-${itemIndex}`} className="item-editor-row">
                    <select
                      value={item.productId}
                      onChange={(event) => onSupplierItemChange(groupIndex, itemIndex, "productId", event.target.value)}
                    >
                      <option value="">Producto manual / sin catalogo</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.sku} | {product.name}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="Codigo de referencia"
                      value={item.sku}
                      onChange={(event) => onSupplierItemChange(groupIndex, itemIndex, "sku", event.target.value)}
                      required
                    />
                    <input
                      placeholder="Descripcion"
                      value={item.description}
                      onChange={(event) => onSupplierItemChange(groupIndex, itemIndex, "description", event.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Cantidad"
                      value={item.quantity}
                      onChange={(event) => onSupplierItemChange(groupIndex, itemIndex, "quantity", event.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Precio"
                      value={item.unitPrice}
                      onChange={(event) => onSupplierItemChange(groupIndex, itemIndex, "unitPrice", event.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => onRemoveSupplierItem(groupIndex, itemIndex)}
                      disabled={group.items.length === 1}
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </form>
  );
}
