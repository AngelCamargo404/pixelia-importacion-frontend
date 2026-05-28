import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { ProductForm, type ProductFormValues } from "../components/forms/ProductForm";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import {
  createProduct,
  createProductFromBrowserCapture,
  createProductFromLink,
  deleteProduct,
  getErrorMessage,
  getProducts,
  getSuppliers,
  updateProduct,
} from "../lib/api";
import {
  buildAlibabaCaptureBookmarklet,
  readBrowserCapturedProductFromHash,
  stripBrowserCapturedProductFromHash,
} from "../lib/alibabaBrowserCapture";
import { formatCurrency } from "../lib/formatters";
import type { ApiResult, Product, ProductPayload, Supplier } from "../lib/types";

const emptyProductForm: ProductFormValues = {
  sku: "",
  name: "",
  category: "General",
  defaultUnitCost: "0",
  defaultMinimumOrderQuantity: "1",
  preferredSupplierId: "",
  preferredSupplierName: "",
  supplierUrl: "",
  sourceUrl: "",
  sourceDomain: "",
  alibabaProductId: "",
  imageUrl: "",
  tags: "",
  notes: "",
};

function buildProductPayload(values: ProductFormValues): ProductPayload {
  return {
    sku: values.sku.trim(),
    name: values.name.trim(),
    category: values.category.trim(),
    defaultUnitCost: Number(values.defaultUnitCost),
    defaultMinimumOrderQuantity: Number(values.defaultMinimumOrderQuantity),
    preferredSupplierId: values.preferredSupplierId ? values.preferredSupplierId : null,
    preferredSupplierName: values.preferredSupplierId ? "" : values.preferredSupplierName.trim(),
    supplierUrl: values.supplierUrl.trim() || null,
    sourceUrl: values.sourceUrl.trim() || null,
    sourceDomain: values.sourceDomain.trim() || null,
    alibabaProductId: values.alibabaProductId.trim() || null,
    imageUrl: values.imageUrl.trim() || null,
    tags: values.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    notes: values.notes.trim(),
  };
}

function buildProductFormValues(product: Product): ProductFormValues {
  return {
    sku: product.sku,
    name: product.name,
    category: product.category,
    defaultUnitCost: String(product.defaultUnitCost),
    defaultMinimumOrderQuantity: String(product.defaultMinimumOrderQuantity),
    preferredSupplierId: product.preferredSupplierId ?? "",
    preferredSupplierName: product.preferredSupplierName,
    supplierUrl: product.supplierUrl ?? "",
    sourceUrl: product.sourceUrl ?? "",
    sourceDomain: product.sourceDomain ?? "",
    alibabaProductId: product.alibabaProductId ?? "",
    imageUrl: product.imageUrl ?? "",
    tags: product.tags.join(", "),
    notes: product.notes,
  };
}

function readSupplierLabel(product: Product) {
  const preferredSupplierName = product.preferredSupplierName.trim();

  if (preferredSupplierName && preferredSupplierName.toLowerCase() !== "alibaba") {
    return preferredSupplierName;
  }

  return "Proveedor pendiente";
}

function sentenceFromImportReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "Ficha lista para cotizar";
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "Ficha parcial util";
  }

  return "Ficha basica";
}

function badgeLabelFromImportReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "Lista";
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "Parcial";
  }

  return "Base";
}

function toneFromImportReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "success" as const;
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "warning" as const;
  }

  return "neutral" as const;
}

function sentenceFromPriceTierCount(product: Product) {
  if (product.priceTiers.length === 0) {
    return "Sin tramos";
  }

  return product.priceTiers.length === 1 ? "1 tramo" : `${product.priceTiers.length} tramos`;
}

function visibleProductTags(product: Product) {
  return product.tags.filter((tag) => tag.trim().toLowerCase() !== "alibaba").slice(0, 2);
}

function readProductSourceLabel(product: Pick<Product, "sourceDomain" | "sourceUrl">) {
  const sourceDomain = product.sourceDomain?.trim();

  if (sourceDomain) {
    return sourceDomain.replace(/^www\./i, "");
  }

  if (product.sourceUrl) {
    try {
      return new URL(product.sourceUrl).hostname.replace(/^www\./i, "");
    } catch {
      return "link externo";
    }
  }

  return "carga manual";
}

function normalizeComparableText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildProductSupportCopy(product: Product) {
  const notes = product.notes.trim();
  const normalizedNotes = normalizeComparableText(notes);
  const normalizedName = normalizeComparableText(product.name);
  const looksDuplicated =
    Boolean(normalizedNotes) &&
    Boolean(normalizedName) &&
    (normalizedNotes === normalizedName ||
      normalizedNotes.startsWith(normalizedName) ||
      normalizedName.startsWith(normalizedNotes) ||
      normalizedNotes.includes(normalizedName.slice(0, Math.min(normalizedName.length, 32))));

  if (notes && !looksDuplicated) {
    return notes;
  }

  if (product.priceTiers.length > 0) {
    return `Referencia con escalas guardadas para cotizar mejor desde ${product.defaultMinimumOrderQuantity.toLocaleString("es-CO")} unidades.`;
  }

  if (product.imageUrl || product.preferredSupplierName || product.sourceUrl) {
    return "Ficha base util para seguir completando proveedor, precios y detalles de compra.";
  }

  return "Referencia manual en estado base. Conviene completar imagen, proveedor o tramos para usarla mejor en cotizaciones.";
}

export function ProductsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [result, setResult] = useState<ApiResult<Product[]> | null>(null);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const [formValues, setFormValues] = useState<ProductFormValues>(emptyProductForm);
  const deferredQuery = useDeferredValue(query);
  const formSectionRef = useRef<HTMLDivElement>(null);
  const skuFieldRef = useRef<HTMLInputElement>(null);
  const bookmarkletHref = useMemo(() => buildAlibabaCaptureBookmarklet(`${window.location.origin}/productos`), []);

  const canManage = user?.role === "admin" || user?.role === "operator";
  const canDelete = user?.role === "admin";
  const syncTone = feedback?.tone === "error" && !result ? "warning" : result ? "success" : "neutral";
  const syncLabel = feedback?.tone === "error" && !result ? "revisar estado" : result ? "informacion actual" : "cargando";

  async function loadProducts() {
    try {
      const [productResponse, supplierResponse] = await Promise.all([getProducts(), getSuppliers()]);
      setResult(productResponse);
      setSuppliers(supplierResponse.data);
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  useEffect(() => {
    const capturedProduct = readBrowserCapturedProductFromHash(location.hash);
    const hasLegacyWindowNameFlag = new URLSearchParams(location.search).get("browserCapture") === "window-name";
    const hasHashCapture = location.hash.includes("browserCapture=");

    if (!hasHashCapture && !hasLegacyWindowNameFlag) {
      return;
    }

    const nextSearchParams = new URLSearchParams(location.search);
    nextSearchParams.delete("browserCapture");
    const nextHash = stripBrowserCapturedProductFromHash(location.hash);

    if (!capturedProduct) {
      setFeedback({
        tone: "error",
        message:
          "No pudimos leer la captura del navegador. Si tenias un marcador guardado antes, vuelve a copiarlo porque ese marcador viejo ya no sirve. Luego reabre el producto en Alibaba y usalo otra vez.",
      });
      void navigate(
        {
          pathname: location.pathname,
          search: nextSearchParams.toString() ? `?${nextSearchParams.toString()}` : "",
          hash: nextHash,
        },
        { replace: true },
      );
      return;
    }

    void (async () => {
      try {
        const savedProduct = await createProductFromBrowserCapture(capturedProduct);
        setResult((current) => ({
          data: [savedProduct, ...(current?.data ?? [])],
          source: "api",
        }));
        setFeedback({
          tone: "success",
          message: "Producto capturado desde tu navegador y agregado al catalogo con sus tramos de precio.",
        });
      } catch (error) {
        setFeedback({ tone: "error", message: getErrorMessage(error) });
      } finally {
        void navigate(
          {
            pathname: location.pathname,
            search: nextSearchParams.toString() ? `?${nextSearchParams.toString()}` : "",
            hash: nextHash,
          },
          { replace: true },
        );
      }
    })();
  }, [location.hash, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!formOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      skuFieldRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [editingId, formOpen]);

  useEffect(() => {
    if (!previewImage) {
      return;
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPreviewImage(null);
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [previewImage]);

  const products = result?.data ?? [];
  const filteredProducts = useMemo(() => {
    const normalized = deferredQuery.toLowerCase().trim();
    if (!normalized) {
      return products;
    }

    return products.filter((product) =>
      [product.sku, product.name, product.category, product.preferredSupplierName, product.sourceDomain ?? "", product.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [deferredQuery, products]);
  const catalogSummary = useMemo(() => {
    return products.reduce(
      (summary, product) => ({
        total: summary.total + 1,
        withAlibabaSource: summary.withAlibabaSource + (product.sourceDomain?.toLowerCase().includes("alibaba") ? 1 : 0),
        withPricingLadders: summary.withPricingLadders + (product.priceTiers.length > 0 ? 1 : 0),
        withSuggestedSupplier:
          summary.withSuggestedSupplier +
          (product.preferredSupplierName && product.preferredSupplierName.trim().toLowerCase() !== "alibaba" ? 1 : 0),
      }),
      {
        total: 0,
        withAlibabaSource: 0,
        withPricingLadders: 0,
        withSuggestedSupplier: 0,
      },
    );
  }, [products]);

  function openCreateForm() {
    setEditingId(null);
    setFormValues(emptyProductForm);
    setFormOpen(true);
    setFeedback(null);
  }

  function openEditForm(product: Product) {
    setEditingId(product.id);
    setFormValues(buildProductFormValues(product));
    setFormOpen(true);
    setExpandedProductId(product.id);
    setFeedback(null);
  }

  function closeForm() {
    setEditingId(null);
    setFormValues(emptyProductForm);
    setFormOpen(false);
  }

  function handleFieldChange(field: keyof ProductFormValues, value: string) {
    setFormValues((current) => {
      if (field === "preferredSupplierId") {
        const linkedSupplier = suppliers.find((supplier) => supplier.id === value);

        return {
          ...current,
          preferredSupplierId: value,
          preferredSupplierName: linkedSupplier?.name ?? (value ? current.preferredSupplierName : ""),
        };
      }

      return {
        ...current,
        [field]: value,
      };
    });
  }

  async function handleLinkSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setExtracting(true);
    setFeedback(null);

    try {
      const savedProduct = await createProductFromLink(linkUrl);
      setResult((current) => ({
        data: [savedProduct, ...(current?.data ?? [])],
        source: "api",
      }));
      setLinkUrl("");
      setFeedback({
        tone: "success",
        message: "Producto agregado al catalogo con la mejor metadata disponible para ese link.",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setExtracting(false);
    }
  }

  async function handleCopyBookmarklet() {
    try {
      await navigator.clipboard.writeText(bookmarkletHref);
      setFeedback({
        tone: "success",
        message:
          "Marcador copiado. Si ya habias creado uno antes, reemplazalo por este nuevo codigo. Luego crea o edita el favorito manualmente y pega ese codigo como URL del marcador.",
      });
    } catch {
      window.prompt("Copia este codigo y pegalo como URL del marcador:", bookmarkletHref);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = buildProductPayload(formValues);
      const savedProduct = editingId ? await updateProduct(editingId, payload) : await createProduct(payload);

      setResult((current) => {
        const existing = current?.data ?? [];
        const nextData = editingId
          ? existing.map((product) => (product.id === editingId ? savedProduct : product))
          : [savedProduct, ...existing];

        return {
          data: nextData,
          source: "api",
        };
      });

      setFeedback({
        tone: "success",
        message: editingId ? "Producto actualizado correctamente." : "Producto creado correctamente.",
      });
      closeForm();
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Esta accion eliminara el producto seleccionado. Deseas continuar?")) {
      return;
    }

    try {
      await deleteProduct(id);
      if (expandedProductId === id) {
        setExpandedProductId(null);
      }
      if (editingId === id) {
        closeForm();
      }
      setResult((current) => ({
        data: (current?.data ?? []).filter((product) => product.id !== id),
        source: "api",
      }));
      setFeedback({ tone: "success", message: "Producto eliminado correctamente." });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  return (
    <div className="page-stack">
      <section className="panel content-panel catalog-workspace-panel">
        <div className="catalog-hero-grid">
          <SectionHeader
            eyebrow="Catalogo"
            title="Referencias reutilizables"
            description="Guarda aqui las referencias que luego vas a usar en Cotizaciones. La idea es que cada ficha conserve proveedor sugerido, MOQ, costo base, imagen y tramos por cantidad."
          />

          <div className="catalog-summary-strip">
            <div>
              <span>Referencias activas</span>
              <strong>{catalogSummary.total}</strong>
            </div>
            <div>
              <span>Con fuente Alibaba</span>
              <strong>{catalogSummary.withAlibabaSource}</strong>
            </div>
            <div>
              <span>Con tramos guardados</span>
              <strong>{catalogSummary.withPricingLadders}</strong>
            </div>
            <div>
              <span>Con proveedor claro</span>
              <strong>{catalogSummary.withSuggestedSupplier}</strong>
            </div>
          </div>
        </div>

        <div className="catalog-import-grid">
          <article className="capture-method-card capture-method-card-primary">
            <div className="capture-method-header">
              <div>
                <p className="eyebrow">Alibaba en navegador</p>
                <h3>Captura recomendada</h3>
              </div>
              <StatusBadge tone="success">mejor precision</StatusBadge>
            </div>
            <p className="muted-text">
              Usa la ficha que ya abriste en tu navegador. Es el camino mas estable cuando quieres conservar imagen, proveedor y tramos de precio tal como se ven en Alibaba.
            </p>
            <div className="capture-step-list">
              <div>
                <span>Paso 1</span>
                <strong>Guarda el marcador</strong>
                <p className="muted-text">Arrastralo o copialo como favorito manual.</p>
              </div>
              <div>
                <span>Paso 2</span>
                <strong>Abre la ficha en Alibaba</strong>
                <p className="muted-text">Hazlo con tu navegacion normal, sin pegar HTML ni tocar consola.</p>
              </div>
              <div>
                <span>Paso 3</span>
                <strong>Vuelve con la captura</strong>
                <p className="muted-text">El favorito te regresa a Productos con la referencia lista.</p>
              </div>
            </div>
            <div className="button-cluster">
              <a className="primary-button" href={bookmarkletHref} draggable>
                Arrastra este marcador
              </a>
              <button type="button" className="secondary-button" onClick={handleCopyBookmarklet}>
                Copiar marcador
              </button>
            </div>
            <div className="notice notice-info">
              Si ya habias creado un favorito antes, reemplazalo por el codigo nuevo. Ese marcador viejo ya no sirve.
            </div>
          </article>

          <article className="capture-method-card">
            <div className="capture-method-header">
              <div>
                <p className="eyebrow">Carga rapida</p>
                <h3>Link directo o ficha manual</h3>
              </div>
              <StatusBadge tone="info">alternativa</StatusBadge>
            </div>
            <p className="muted-text">
              Usa esta via si la ficha publica responde bien o si solo quieres crear una referencia base y luego completarla a mano.
            </p>
            <form className="catalog-import-form" onSubmit={handleLinkSubmit}>
              <input
                className="search-input"
                type="url"
                placeholder="Pega aqui el link del producto para crear la referencia"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                disabled={!canManage || extracting}
                required
              />
              <div className="button-cluster">
                <button type="submit" className="primary-button" disabled={!canManage || extracting}>
                  {extracting ? "Leyendo link..." : "Agregar por link"}
                </button>
                {canManage ? (
                  <button type="button" className="secondary-button" onClick={openCreateForm}>
                    Agregar manual
                  </button>
                ) : null}
              </div>
            </form>
            <div className="capture-inline-hints">
              <span className="tag-pill">Util para cargas rapidas</span>
              <span className="tag-pill">Bueno para referencias simples</span>
              <span className="tag-pill">Editable despues</span>
            </div>
          </article>
        </div>

        <div className="catalog-results-shell">
          <div className="catalog-results-header">
            <div>
              <p className="eyebrow">Catalogo actual</p>
              <h3>{filteredProducts.length} referencias visibles</h3>
            </div>
            <div className="button-cluster">
              <StatusBadge tone={syncTone}>{syncLabel}</StatusBadge>
              {query.trim() ? <StatusBadge tone="info">filtro activo</StatusBadge> : null}
            </div>
          </div>
          <div className="toolbar-row">
            <input
              className="search-input"
              type="search"
              placeholder="Buscar codigo, producto, categoria o proveedor"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>

        {feedback ? <FeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}

        {formOpen && canManage ? (
          <div ref={formSectionRef} className="panel entity-form-panel">
            <ProductForm
              mode={editingId ? "edit" : "create"}
              pending={saving}
              values={formValues}
              suppliers={suppliers}
              skuInputRef={skuFieldRef}
              onFieldChange={handleFieldChange}
              onSubmit={handleSubmit}
              onCancel={closeForm}
            />
          </div>
        ) : null}
      </section>

      <section className="product-grid product-reference-grid">
        {filteredProducts.length > 0 ? (
          filteredProducts.map((product) => (
            <article key={product.id} className="panel product-card sourcing-list-card product-reference-card">
              <div className="product-reference-overview">
                <div className="product-reference-visual">
                  {product.imageUrl ? (
                    <button
                      type="button"
                      className="sourcing-thumb-button"
                      onClick={() => setPreviewImage({ src: product.imageUrl as string, title: product.name })}
                      aria-label={`Ampliar imagen de ${product.name}`}
                    >
                      <img className="sourcing-thumb-media" src={product.imageUrl} alt={product.name} loading="lazy" />
                      <span className="sourcing-thumb-caption">Ampliar</span>
                    </button>
                  ) : (
                    <div className="sourcing-thumb-placeholder">
                      <span>Sin imagen</span>
                    </div>
                  )}

                  <div className="product-reference-source">
                    <span>Fuente</span>
                    <strong>{readProductSourceLabel(product)}</strong>
                  </div>
                </div>

                <div className="product-reference-content">
                  <div className="product-reference-head">
                    <div className="product-reference-copy">
                      <div className="product-reference-kicker">
                        <p className="eyebrow">{product.category}</p>
                      </div>
                      {product.sourceUrl ? (
                        <a className="card-link" href={product.sourceUrl} target="_blank" rel="noreferrer">
                          <h3 className="product-card-title" title={product.name}>
                            {product.name}
                          </h3>
                        </a>
                      ) : (
                        <h3 className="product-card-title" title={product.name}>
                          {product.name}
                        </h3>
                      )}
                      {product.supplierUrl && readSupplierLabel(product) !== "Proveedor pendiente" ? (
                        <a
                          className="muted-text muted-link product-reference-supplier"
                          href={product.supplierUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={readSupplierLabel(product)}
                        >
                          {readSupplierLabel(product)}
                        </a>
                      ) : (
                        <p className="muted-text product-reference-supplier" title={readSupplierLabel(product)}>
                          {readSupplierLabel(product)}
                        </p>
                      )}
                      <p className="muted-text product-reference-note" title={buildProductSupportCopy(product)}>
                        {buildProductSupportCopy(product)}
                      </p>
                    </div>

                    <div className="button-cluster product-reference-statuses">
                      <StatusBadge tone="info">{product.sku}</StatusBadge>
                      <StatusBadge tone={toneFromImportReadiness(product)}>{badgeLabelFromImportReadiness(product)}</StatusBadge>
                    </div>
                  </div>

                  <div className="sourcing-inline-metrics product-card-metrics product-reference-metrics">
                    <div>
                      <span>Costo base</span>
                      <strong>{formatCurrency(product.defaultUnitCost)}</strong>
                    </div>
                    <div>
                      <span>MOQ base</span>
                      <strong>{product.defaultMinimumOrderQuantity.toLocaleString("es-CO")} uds</strong>
                    </div>
                    <div>
                      <span>Tramos</span>
                      <strong>{sentenceFromPriceTierCount(product)}</strong>
                    </div>
                  </div>

                  {product.alibabaProductId || product.priceTiers.length > 0 || visibleProductTags(product).length > 0 ? (
                    <div className="tag-row sourcing-list-tags">
                      {product.alibabaProductId ? <span className="tag-pill">Alibaba ID {product.alibabaProductId}</span> : null}
                      {product.priceTiers.length > 0 ? (
                        <span className="tag-pill">
                          {product.priceTiers.length === 1 ? "1 tramo guardado" : `${product.priceTiers.length} tramos guardados`}
                        </span>
                      ) : null}
                      {visibleProductTags(product).map((tag) => (
                        <span key={tag} className="tag-pill">
                          {tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="supplier-card-footer sourcing-list-footer product-reference-actions">
                    <div className="button-cluster">
                      {product.sourceUrl ? (
                        <a className="ghost-button" href={product.sourceUrl} target="_blank" rel="noreferrer">
                          Abrir ficha
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => setExpandedProductId((current) => (current === product.id ? null : product.id))}
                      >
                        {expandedProductId === product.id ? "Ocultar detalles" : "Ver detalles"}
                      </button>
                    </div>
                    <div className="button-cluster">
                      {canManage ? (
                        <button type="button" className="secondary-button" onClick={() => openEditForm(product)}>
                          Editar
                        </button>
                      ) : null}
                      {canDelete ? (
                        <button type="button" className="ghost-button" onClick={() => handleDelete(product.id)}>
                          Eliminar
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              {expandedProductId === product.id ? (
                <div className="sourcing-details-panel">
                  <div className="sourcing-details-grid product-card-details">
                    <div>
                      <span>Proveedor sugerido</span>
                      {product.supplierUrl && readSupplierLabel(product) !== "Proveedor pendiente" ? (
                        <a className="detail-link" href={product.supplierUrl} target="_blank" rel="noreferrer">
                          <strong>{readSupplierLabel(product)}</strong>
                        </a>
                      ) : (
                        <strong>{readSupplierLabel(product)}</strong>
                      )}
                    </div>
                    <div>
                      <span>Fuente</span>
                      <strong>{readProductSourceLabel(product)}</strong>
                    </div>
                    <div>
                      <span>SKU</span>
                      <strong>{product.sku}</strong>
                    </div>
                    <div>
                      <span>MOQ base</span>
                      <strong>{product.defaultMinimumOrderQuantity.toLocaleString("es-CO")} uds</strong>
                    </div>
                  </div>
                  {product.priceTiers.length > 0 ? (
                    <div className="tag-row sourcing-list-tags">
                      {product.priceTiers.map((tier) => (
                        <span key={`${product.id}-${tier.ladderLabel}`} className="tag-pill">
                          {tier.ladderLabel}: {formatCurrency(tier.unitPrice)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {product.notes ? <p className="muted-text supplier-notes">{product.notes}</p> : null}
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <div className="panel empty-inline-state">
            {products.length === 0
              ? "No hay productos registrados todavia."
              : "No hay productos que coincidan con la busqueda actual."}
          </div>
        )}
      </section>

      {previewImage ? (
        <div className="image-preview-backdrop" role="dialog" aria-modal="true" onClick={() => setPreviewImage(null)}>
          <div className="panel image-preview-panel" onClick={(event) => event.stopPropagation()}>
            <div className="image-preview-header">
              <strong>{previewImage.title}</strong>
              <button type="button" className="ghost-button" onClick={() => setPreviewImage(null)}>
                Cerrar
              </button>
            </div>
            <img className="image-preview-media" src={previewImage.src} alt={previewImage.title} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
