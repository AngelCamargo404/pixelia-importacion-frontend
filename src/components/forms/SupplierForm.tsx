import { InfoLabel } from "../InfoTooltip";
import type { Supplier } from "../../lib/types";

export type SupplierFormValues = {
  name: string;
  country: string;
  status: Supplier["status"];
  leadTimeDays: string;
  minimumOrderValue: string;
  unitPriceSample: string;
  tradeAssurance: boolean;
  tags: string;
  notes: string;
};

type SupplierFormProps = {
  mode: "create" | "edit";
  pending: boolean;
  values: SupplierFormValues;
  onFieldChange: (field: keyof SupplierFormValues, value: string | boolean) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
};

export function SupplierForm({ mode, pending, values, onFieldChange, onSubmit, onCancel }: SupplierFormProps) {
  return (
    <form className="entity-form" onSubmit={onSubmit}>
      <div className="form-header-row">
        <div>
          <p className="eyebrow">Proveedor</p>
          <h3>{mode === "create" ? "Nuevo proveedor" : "Editar proveedor"}</h3>
        </div>

        <div className="form-action-row">
          <button type="button" className="ghost-button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? "Guardando..." : mode === "create" ? "Crear proveedor" : "Guardar cambios"}
          </button>
        </div>
      </div>

      <div className="form-grid form-grid-two">
        <label className="field-group">
          <span>Nombre</span>
          <input value={values.name} onChange={(event) => onFieldChange("name", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Pais</span>
          <input value={values.country} onChange={(event) => onFieldChange("country", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Estado</span>
          <select value={values.status} onChange={(event) => onFieldChange("status", event.target.value)}>
            <option value="new">nuevo</option>
            <option value="review">en revision</option>
            <option value="approved">aprobado</option>
          </select>
        </label>
        <label className="field-group">
          <span>Tiempo de entrega (dias)</span>
          <input
            type="number"
            min="0"
            value={values.leadTimeDays}
            onChange={(event) => onFieldChange("leadTimeDays", event.target.value)}
            required
          />
        </label>
        <label className="field-group">
          <InfoLabel
            tooltip="Es el valor minimo en dolares que el proveedor exige para aceptar la orden. Aqui se registra como monto minimo de pedido."
            ariaLabel="Definicion de monto minimo de pedido"
          >
            Monto minimo de pedido (USD)
          </InfoLabel>
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.minimumOrderValue}
            onChange={(event) => onFieldChange("minimumOrderValue", event.target.value)}
            required
          />
        </label>
        <label className="field-group">
          <span>Precio muestra USD</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.unitPriceSample}
            onChange={(event) => onFieldChange("unitPriceSample", event.target.value)}
            required
          />
        </label>
      </div>

      <label className="field-group field-group-inline">
        <input
          type="checkbox"
          checked={values.tradeAssurance}
          onChange={(event) => onFieldChange("tradeAssurance", event.target.checked)}
        />
        <span>Compra protegida activa</span>
      </label>

      <div className="form-grid">
        <label className="field-group">
          <span>Tags</span>
          <input
            value={values.tags}
            onChange={(event) => onFieldChange("tags", event.target.value)}
            placeholder="LED, OEM, Top seller"
          />
        </label>
        <label className="field-group">
          <span>Notas</span>
          <textarea value={values.notes} onChange={(event) => onFieldChange("notes", event.target.value)} rows={4} />
        </label>
      </div>
    </form>
  );
}
