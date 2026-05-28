import type { RefObject } from "react";
import { InfoLabel } from "../InfoTooltip";
import type { Product, Supplier } from "../../lib/types";

export type ProductFormValues = {
  sku: string;
  name: string;
  category: string;
  defaultUnitCost: string;
  defaultMinimumOrderQuantity: string;
  preferredSupplierId: string;
  preferredSupplierName: string;
  supplierUrl: string;
  sourceUrl: string;
  sourceDomain: string;
  alibabaProductId: string;
  imageUrl: string;
  tags: string;
  notes: string;
};

type ProductFormProps = {
  mode: "create" | "edit";
  pending: boolean;
  values: ProductFormValues;
  suppliers: Supplier[];
  skuInputRef?: RefObject<HTMLInputElement>;
  onFieldChange: (field: keyof ProductFormValues, value: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
};

export function ProductForm({
  mode,
  pending,
  values,
  suppliers,
  skuInputRef,
  onFieldChange,
  onSubmit,
  onCancel,
}: ProductFormProps) {
  return (
    <form className="entity-form" onSubmit={onSubmit}>
      <div className="form-header-row">
        <div>
          <p className="eyebrow">Producto</p>
          <h3>{mode === "create" ? "Nuevo producto" : "Editar producto"}</h3>
        </div>

        <div className="form-action-row">
          <button type="button" className="ghost-button" onClick={onCancel}>
            Cancelar
          </button>
          <button type="submit" className="primary-button" disabled={pending}>
            {pending ? "Guardando..." : mode === "create" ? "Crear producto" : "Guardar cambios"}
          </button>
        </div>
      </div>

      <div className="form-grid form-grid-two">
        <label className="field-group">
          <InfoLabel
            tooltip="Es el codigo de referencia unico con el que identificas y buscas una referencia en catalogo y en las ordenes de compra."
            ariaLabel="Definicion de codigo de referencia del producto"
          >
            Codigo de referencia del producto
          </InfoLabel>
          <input ref={skuInputRef} value={values.sku} onChange={(event) => onFieldChange("sku", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Nombre</span>
          <input value={values.name} onChange={(event) => onFieldChange("name", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Categoria</span>
          <input value={values.category} onChange={(event) => onFieldChange("category", event.target.value)} required />
        </label>
        <label className="field-group">
          <span>Costo base USD</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.defaultUnitCost}
            onChange={(event) => onFieldChange("defaultUnitCost", event.target.value)}
            required
          />
        </label>
        <label className="field-group">
          <InfoLabel
            tooltip="Es la cantidad minima de unidades que normalmente exige el proveedor para fabricar o despachar esta referencia."
            ariaLabel="Definicion de cantidad minima de pedido base"
          >
            Cantidad minima de pedido base
          </InfoLabel>
          <input
            type="number"
            min="1"
            value={values.defaultMinimumOrderQuantity}
            onChange={(event) => onFieldChange("defaultMinimumOrderQuantity", event.target.value)}
            required
          />
        </label>
        <label className="field-group">
          <span>Proveedor sugerido</span>
          <select
            value={values.preferredSupplierId}
            onChange={(event) => onFieldChange("preferredSupplierId", event.target.value)}
          >
            <option value="">Proveedor manual / sin sugerencia</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-group form-grid-full">
          <span>Nombre proveedor sugerido</span>
          <input
            value={values.preferredSupplierName}
            onChange={(event) => onFieldChange("preferredSupplierName", event.target.value)}
            disabled={Boolean(values.preferredSupplierId)}
            placeholder={values.preferredSupplierId ? "Se sincroniza desde el proveedor vinculado" : "Nombre libre del proveedor"}
          />
        </label>
        <label className="field-group form-grid-full">
          <span>Tags</span>
          <input value={values.tags} onChange={(event) => onFieldChange("tags", event.target.value)} placeholder="LED, Core, Upsell" />
        </label>
        <label className="field-group form-grid-full">
          <span>Notas</span>
          <textarea value={values.notes} onChange={(event) => onFieldChange("notes", event.target.value)} rows={4} />
        </label>
      </div>
    </form>
  );
}
