import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { SectionHeader } from "../components/SectionHeader";
import { StatusBadge } from "../components/StatusBadge";
import {
  createSourcingItem,
  deleteSourcingItem,
  getErrorMessage,
  getProducts,
  getSourcingItems,
  updateSourcingItem,
} from "../lib/api";
import { formatCurrency } from "../lib/formatters";
import type { ApiResult, Product, SourcingItem, SourcingItemPayload, SourcingItemStatus } from "../lib/types";

type SourcingFormValues = {
  sourceUrl: string;
  supplierUrl: string;
  productTitle: string;
  supplierName: string;
  imageUrl: string;
  category: string;
  quantity: string;
  moq: string;
  estimatedUnitCost: string;
  shippingUnitCost: string;
  currency: string;
  incoterm: string;
  leadTimeDays: string;
  status: SourcingItemStatus;
  notes: string;
};

const emptySourcingForm: SourcingFormValues = {
  sourceUrl: "",
  supplierUrl: "",
  productTitle: "",
  supplierName: "",
  imageUrl: "",
  category: "General",
  quantity: "1",
  moq: "1",
  estimatedUnitCost: "0",
  shippingUnitCost: "0",
  currency: "USD",
  incoterm: "FOB",
  leadTimeDays: "30",
  status: "researching",
  notes: "",
};

function buildSourcingPayload(values: SourcingFormValues): SourcingItemPayload {
  return {
    sourceUrl: values.sourceUrl.trim() || null,
    supplierUrl: values.supplierUrl.trim() || null,
    productTitle: values.productTitle.trim(),
    supplierName: values.supplierName.trim(),
    imageUrl: values.imageUrl.trim() || null,
    category: values.category.trim() || "General",
    quantity: Number(values.quantity),
    moq: Number(values.moq),
    estimatedUnitCost: Number(values.estimatedUnitCost),
    shippingUnitCost: Number(values.shippingUnitCost),
    currency: values.currency.trim().toUpperCase() || "USD",
    incoterm: values.incoterm.trim().toUpperCase() || "FOB",
    leadTimeDays: Number(values.leadTimeDays),
    status: values.status,
    notes: values.notes.trim(),
  };
}

function buildSourcingFormValues(item: SourcingItem): SourcingFormValues {
  return {
    sourceUrl: item.sourceUrl ?? "",
    supplierUrl: item.supplierUrl ?? "",
    productTitle: item.productTitle,
    supplierName: item.supplierName,
    imageUrl: item.imageUrl ?? "",
    category: item.category,
    quantity: String(item.quantity),
    moq: String(item.moq),
    estimatedUnitCost: String(item.estimatedUnitCost),
    shippingUnitCost: String(item.shippingUnitCost),
    currency: item.currency,
    incoterm: item.incoterm,
    leadTimeDays: String(item.leadTimeDays),
    status: item.status,
    notes: item.notes,
  };
}

function buildSourcingPayloadFromProduct(product: Product, quantity: number, shippingUnitCost: number): SourcingItemPayload {
  const matchedPriceTier = selectProductPriceTier(product, quantity);

  return {
    sourceUrl: product.sourceUrl,
    supplierUrl: product.supplierUrl,
    productTitle: product.name,
    supplierName: product.preferredSupplierName || product.sourceDomain || "",
    imageUrl: product.imageUrl,
    category: product.category,
    quantity,
    moq: product.defaultMinimumOrderQuantity,
    estimatedUnitCost: matchedPriceTier?.unitPrice ?? product.defaultUnitCost,
    shippingUnitCost,
    currency: "USD",
    incoterm: "FOB",
    leadTimeDays: 30,
    status: "researching",
    notes: product.notes,
    confidence: product.priceTiers.length > 0 || product.imageUrl ? "extracted" : "manual",
    extracted: {
      title: product.name,
      description: product.notes || null,
      imageUrl: product.imageUrl,
      priceText: matchedPriceTier?.priceText ?? null,
      canonicalUrl: product.sourceUrl,
      siteName: product.sourceDomain,
      matchedPriceTierLabel: matchedPriceTier?.ladderLabel ?? null,
      priceTiers: product.priceTiers,
    },
  };
}

function selectProductPriceTier(product: Product, quantity: number) {
  return (
    product.priceTiers.find(
      (tier) => quantity >= tier.minQuantity && (tier.maxQuantity === null || quantity <= tier.maxQuantity),
    ) ??
    [...product.priceTiers].reverse().find((tier) => quantity >= tier.minQuantity) ??
    product.priceTiers[0] ??
    null
  );
}

function readCatalogSupplierLabel(product: Product) {
  const preferredSupplierName = product.preferredSupplierName.trim();

  if (preferredSupplierName && preferredSupplierName.toLowerCase() !== "alibaba") {
    return preferredSupplierName;
  }

  const sourceDomain = product.sourceDomain?.trim();

  if (sourceDomain) {
    return sourceDomain.replace(/^www\./i, "");
  }

  return "Proveedor pendiente";
}

function sentenceFromCatalogReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "lista para cotizar";
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "ficha parcial util";
  }

  return "ficha basica";
}

function badgeLabelFromCatalogReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "Lista";
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "Parcial";
  }

  return "Base";
}

function toneFromCatalogReadiness(product: Product) {
  if (product.priceTiers.length > 0 && product.imageUrl && product.preferredSupplierName) {
    return "success" as const;
  }

  if (product.priceTiers.length > 0 || product.imageUrl || product.preferredSupplierName) {
    return "warning" as const;
  }

  return "neutral" as const;
}

function sentenceFromCatalogPriceTierCount(product: Product) {
  if (product.priceTiers.length === 0) {
    return "Sin tramos";
  }

  return product.priceTiers.length === 1 ? "1 tramo" : `${product.priceTiers.length} tramos`;
}

function visibleCatalogTags(product: Product) {
  return product.tags.filter((tag) => tag.trim().toLowerCase() !== "alibaba").slice(0, 2);
}

function readCatalogSourceLabel(product: Pick<Product, "sourceDomain" | "sourceUrl">) {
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

function buildCatalogSupportCopy(product: Product) {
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
    return "Ficha base util para revisar visualmente la referencia y completar una cotizacion preliminar.";
  }

  return "Referencia manual en estado base. Conviene completar imagen, proveedor o tramos para identificarla mas rapido.";
}

function sentenceFromSourcingStatus(status: SourcingItemStatus) {
  switch (status) {
    case "quoted":
      return "cotizado";
    case "sample_requested":
      return "muestra solicitada";
    case "ready":
      return "listo para ordenar";
    case "discarded":
      return "descartado";
    default:
      return "pendiente de cotizar";
  }
}

function toneFromSourcingStatus(status: SourcingItemStatus) {
  switch (status) {
    case "ready":
      return "success" as const;
    case "quoted":
    case "sample_requested":
      return "info" as const;
    case "discarded":
      return "critical" as const;
    default:
      return "warning" as const;
  }
}

function sentenceFromConfidence(confidence: SourcingItem["confidence"]) {
  switch (confidence) {
    case "extracted":
      return "metadata extraida";
    case "partial":
      return "extraccion parcial";
    default:
      return "dato manual";
  }
}

function toneFromConfidence(confidence: SourcingItem["confidence"]) {
  switch (confidence) {
    case "extracted":
      return "success" as const;
    case "partial":
      return "warning" as const;
    default:
      return "neutral" as const;
  }
}

function estimateLineTotal(item: SourcingItem) {
  return item.quantity * (item.estimatedUnitCost + item.shippingUnitCost);
}

function estimateLineShippingTotal(item: SourcingItem) {
  return item.quantity * item.shippingUnitCost;
}

function readHostname(url: string | null) {
  if (!url) {
    return "Sin link";
  }

  try {
    return new URL(url).hostname;
  } catch {
    return "Link guardado";
  }
}

function resolveSupplierUrl(item: Pick<SourcingItem, "sourceDomain" | "sourceUrl" | "supplierUrl">) {
  if (item.supplierUrl) {
    return item.supplierUrl;
  }

  if (item.sourceUrl && item.sourceDomain?.toLowerCase().includes("alibaba")) {
    return item.sourceUrl;
  }

  return null;
}

export function SourcingPage() {
  const { user } = useAuth();
  const [result, setResult] = useState<ApiResult<SourcingItem[]> | null>(null);
  const [catalogResult, setCatalogResult] = useState<ApiResult<Product[]> | null>(null);
  const [query, setQuery] = useState("");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedQuantity, setSelectedQuantity] = useState("1");
  const [selectedShippingUnitCost, setSelectedShippingUnitCost] = useState("0");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<SourcingFormValues>(emptySourcingForm);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const deferredQuery = useDeferredValue(query);
  const deferredCatalogQuery = useDeferredValue(catalogQuery);
  const formSectionRef = useRef<HTMLElement | null>(null);
  const productFieldRef = useRef<HTMLInputElement | null>(null);

  const canManage = user?.role === "admin" || user?.role === "operator";

  async function loadContext() {
    try {
      const [sourcingResponse, productsResponse] = await Promise.all([getSourcingItems(), getProducts()]);
      setResult(sourcingResponse);
      setCatalogResult(productsResponse);
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    void loadContext();
  }, []);

  useEffect(() => {
    if (!formOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      productFieldRef.current?.focus();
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

  const items = result?.data ?? [];
  const catalogProducts = catalogResult?.data ?? [];
  const selectedProduct = useMemo(
    () => catalogProducts.find((product) => product.id === selectedProductId) ?? null,
    [catalogProducts, selectedProductId],
  );
  const selectedQuantityNumber = Math.max(1, Number(selectedQuantity) || selectedProduct?.defaultMinimumOrderQuantity || 1);
  const selectedShippingUnitCostNumber = Math.max(0, Number(selectedShippingUnitCost) || 0);
  const selectedProductPriceTier = useMemo(
    () => (selectedProduct ? selectProductPriceTier(selectedProduct, selectedQuantityNumber) : null),
    [selectedProduct, selectedQuantityNumber],
  );
  const selectedProductUnitCost = selectedProductPriceTier?.unitPrice ?? selectedProduct?.defaultUnitCost ?? 0;
  const selectedCombinedUnitCost = selectedProductUnitCost + selectedShippingUnitCostNumber;

  useEffect(() => {
    if (!selectedProduct) {
      return;
    }

    setSelectedQuantity(String(selectedProduct.defaultMinimumOrderQuantity));
    setSelectedShippingUnitCost("0");
  }, [selectedProduct]);

  const catalogSummary = useMemo(() => {
    return catalogProducts.reduce(
      (summary, product) => ({
        total: summary.total + 1,
        withImage: summary.withImage + (product.imageUrl ? 1 : 0),
        withPricingLadders: summary.withPricingLadders + (product.priceTiers.length > 0 ? 1 : 0),
        withSupplier: summary.withSupplier + (product.preferredSupplierName.trim() ? 1 : 0),
      }),
      {
        total: 0,
        withImage: 0,
        withPricingLadders: 0,
        withSupplier: 0,
      },
    );
  }, [catalogProducts]);

  const filteredCatalogProducts = useMemo(() => {
    const normalized = deferredCatalogQuery.toLowerCase().trim();
    const matches = !normalized
      ? catalogProducts
      : catalogProducts.filter((product) =>
          [
            product.sku,
            product.name,
            product.category,
            product.preferredSupplierName,
            product.sourceDomain ?? "",
            product.tags.join(" "),
            product.notes,
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalized),
        );

    if (!selectedProductId) {
      return matches;
    }

    return [...matches].sort((left, right) => Number(right.id === selectedProductId) - Number(left.id === selectedProductId));
  }, [catalogProducts, deferredCatalogQuery, selectedProductId]);

  const filteredItems = useMemo(() => {
    const normalized = deferredQuery.toLowerCase().trim();
    if (!normalized) {
      return items;
    }

    return items.filter((item) =>
      [
        item.productTitle,
        item.supplierName,
        item.category,
        item.status,
        item.notes,
        item.sourceDomain ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [deferredQuery, items]);
  const totals = useMemo(() => {
    return items.reduce(
      (summary, item) => ({
        estimatedSubtotal: summary.estimatedSubtotal + estimateLineTotal(item),
        shippingSubtotal: summary.shippingSubtotal + estimateLineShippingTotal(item),
        quotedItems: summary.quotedItems + (item.status === "quoted" || item.status === "ready" ? 1 : 0),
        totalItems: summary.totalItems + 1,
        totalUnits: summary.totalUnits + item.quantity,
      }),
      {
        estimatedSubtotal: 0,
        shippingSubtotal: 0,
        quotedItems: 0,
        totalItems: 0,
        totalUnits: 0,
      },
    );
  }, [items]);

  function openEditForm(item: SourcingItem) {
    setEditingId(item.id);
    setFormValues(buildSourcingFormValues(item));
    setFormOpen(true);
    setExpandedItemId(item.id);
    setFeedback(null);
  }

  function closeForm() {
    setEditingId(null);
    setFormValues(emptySourcingForm);
    setFormOpen(false);
  }

  function handleFieldChange(field: keyof SourcingFormValues, value: string) {
    setFormValues((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleCatalogSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (!selectedProduct) {
      setFeedback({ tone: "error", message: "Selecciona un producto guardado para agregarlo a la cotizacion." });
      return;
    }

    const quantity = Math.max(1, Number(selectedQuantity) || selectedProduct.defaultMinimumOrderQuantity || 1);
    const duplicateItem = items.find(
      (item) =>
        (selectedProduct.alibabaProductId && item.alibabaProductId === selectedProduct.alibabaProductId) ||
        (selectedProduct.sourceUrl && item.sourceUrl === selectedProduct.sourceUrl) ||
        item.productTitle.trim().toLowerCase() === selectedProduct.name.trim().toLowerCase(),
    );

    if (duplicateItem) {
      setExpandedItemId(duplicateItem.id);
      openEditForm(duplicateItem);
      setFeedback({
        tone: "info",
        message: "Ese producto ya estaba en la cotizacion. Abrimos la linea para que ajustes cantidad, costo o estado.",
      });
      return;
    }

    setAddingProduct(true);

    try {
      const item = await createSourcingItem(
        buildSourcingPayloadFromProduct(selectedProduct, quantity, selectedShippingUnitCostNumber),
      );
      setResult((current) => ({
        data: [item, ...(current?.data ?? [])],
        source: "api",
      }));
      setSelectedProductId("");
      setSelectedQuantity("1");
      setSelectedShippingUnitCost("0");
      setFeedback({
        tone: "success",
        message: "Producto agregado a la cotizacion usando la referencia guardada en catalogo.",
      });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setAddingProduct(false);
    }
  }

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const payload = buildSourcingPayload(formValues);
      const savedItem = editingId ? await updateSourcingItem(editingId, payload) : await createSourcingItem(payload);

      setResult((current) => {
        const existing = current?.data ?? [];
        return {
          data: editingId
            ? existing.map((item) => (item.id === editingId ? savedItem : item))
            : [savedItem, ...existing],
          source: "api",
        };
      });
      setFeedback({
        tone: "success",
        message: editingId ? "Producto por cotizar actualizado correctamente." : "Producto manual agregado correctamente.",
      });
      closeForm();
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Esto eliminara el producto de esta cotizacion preliminar. Deseas continuar?")) {
      return;
    }

    setFeedback(null);

    try {
      await deleteSourcingItem(id);
      if (expandedItemId === id) {
        setExpandedItemId(null);
      }
      if (editingId === id) {
        closeForm();
      }
      setResult((current) => ({
        data: (current?.data ?? []).filter((item) => item.id !== id),
        source: "api",
      }));
      setFeedback({ tone: "success", message: "Producto eliminado de la lista." });
    } catch (error) {
      setFeedback({ tone: "error", message: getErrorMessage(error) });
    }
  }

  return (
    <div className="page-stack">
      <section className="panel cost-hero">
        <SectionHeader
          eyebrow="Cotizacion inicial"
          title="Cotizaciones construidas desde tu catalogo"
          description="Aqui ya no creas productos nuevos. Selecciona referencias guardadas en Productos, define la cantidad objetivo y arma una cotizacion preliminar con tu lista real."
        />

        <form className="catalog-quote-form" onSubmit={handleCatalogSubmit}>
          <div className="catalog-picker-shell">
            <div className="catalog-picker-toolbar">
              <label className="field-group catalog-picker-search">
                <span>Buscar producto guardado</span>
                <input
                  className="search-input"
                  type="search"
                  placeholder="SKU, nombre, proveedor, categoria o tags"
                  value={catalogQuery}
                  onChange={(event) => setCatalogQuery(event.target.value)}
                />
              </label>

              <div className="catalog-summary-strip catalog-picker-summary-strip">
                <div>
                  <span>Referencias</span>
                  <strong>{catalogSummary.total}</strong>
                </div>
                <div>
                  <span>Con imagen</span>
                  <strong>{catalogSummary.withImage}</strong>
                </div>
                <div>
                  <span>Con tramos</span>
                  <strong>{catalogSummary.withPricingLadders}</strong>
                </div>
                <div>
                  <span>Con proveedor</span>
                  <strong>{catalogSummary.withSupplier}</strong>
                </div>
              </div>
            </div>

            <div className="catalog-picker-body">
              <div className="catalog-picker-results-shell">
                <div className="catalog-picker-results-header">
                  <div>
                    <span>Referencias visibles</span>
                    <strong>{filteredCatalogProducts.length === 1 ? "1 producto" : `${filteredCatalogProducts.length} productos`}</strong>
                  </div>
                  <p className="muted-text">
                    Busca por SKU, nombre, proveedor o categoria para encontrar la referencia correcta mas rapido.
                  </p>
                </div>

                {filteredCatalogProducts.length > 0 ? (
                  <div className="catalog-picker-grid" role="listbox" aria-label="Productos guardados para cotizar">
                    {filteredCatalogProducts.map((product) => {
                      const isSelected = product.id === selectedProductId;

                      return (
                        <article
                          key={product.id}
                          role="option"
                          aria-selected={isSelected}
                          aria-disabled={addingProduct}
                          tabIndex={addingProduct ? -1 : 0}
                          className={`catalog-picker-card${isSelected ? " catalog-picker-card-active" : ""}${addingProduct ? " catalog-picker-card-disabled" : ""}`}
                          onClick={() => {
                            if (!addingProduct) {
                              setSelectedProductId(product.id);
                            }
                          }}
                          onKeyDown={(event) => {
                            if (addingProduct) {
                              return;
                            }

                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedProductId(product.id);
                            }
                          }}
                        >
                          <div className="catalog-picker-card-visual">
                            {product.imageUrl ? (
                              <img className="catalog-picker-card-image" src={product.imageUrl} alt={product.name} loading="lazy" />
                            ) : (
                              <div className="sourcing-thumb-placeholder catalog-picker-card-placeholder">
                                <span>{product.category || "Sin imagen"}</span>
                              </div>
                            )}
                            <span className="catalog-picker-card-selection">{isSelected ? "Seleccionado" : "Seleccionar"}</span>
                          </div>

                          <div className="catalog-picker-card-content">
                            <div className="catalog-picker-card-head">
                              <div className="catalog-picker-card-copy">
                                <div className="catalog-picker-card-kicker">
                                  <p className="eyebrow">{product.category}</p>
                                  <span className="catalog-picker-card-source">{readCatalogSourceLabel(product)}</span>
                                </div>
                                <h3 title={product.name}>{product.name}</h3>
                                <p className="muted-text catalog-picker-card-supplier" title={readCatalogSupplierLabel(product)}>
                                  {readCatalogSupplierLabel(product)}
                                </p>
                              </div>
                              <div className="button-cluster catalog-picker-card-badges">
                                <StatusBadge tone="info">{product.sku}</StatusBadge>
                                <StatusBadge tone={toneFromCatalogReadiness(product)}>{badgeLabelFromCatalogReadiness(product)}</StatusBadge>
                              </div>
                            </div>

                            <p className="muted-text catalog-picker-card-note" title={buildCatalogSupportCopy(product)}>
                              {buildCatalogSupportCopy(product)}
                            </p>

                            <div className="catalog-picker-card-metrics">
                              <div>
                                <span>Costo base</span>
                                <strong>{formatCurrency(product.defaultUnitCost)}</strong>
                              </div>
                              <div>
                                <span>MOQ</span>
                                <strong>{product.defaultMinimumOrderQuantity.toLocaleString("es-CO")} uds</strong>
                              </div>
                              <div>
                                <span>Tramos</span>
                                <strong>{sentenceFromCatalogPriceTierCount(product)}</strong>
                              </div>
                            </div>

                            <div className="tag-row sourcing-list-tags catalog-picker-card-tags">
                              {product.alibabaProductId ? <span className="tag-pill">Alibaba ID {product.alibabaProductId}</span> : null}
                              {product.priceTiers.length > 0 ? <span className="tag-pill">Escala guardada</span> : null}
                              {visibleCatalogTags(product).map((tag) => (
                                <span key={`${product.id}-${tag}`} className="tag-pill">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="panel empty-inline-state">
                    {catalogProducts.length === 0
                      ? "Todavia no hay productos guardados en el catalogo."
                      : "No hay productos que coincidan con la busqueda actual."}
                  </div>
                )}
              </div>

              <aside className="catalog-picker-selection">
                <div className="catalog-picker-selection-head">
                  <div>
                    <span className="eyebrow">Producto elegido</span>
                    <p className="muted-text">
                      {selectedProduct
                        ? "Revisa la referencia, valida el tramo y define cuantas unidades quieres cotizar."
                        : "Selecciona una referencia del catalogo para revisar mejor la informacion antes de cotizar."}
                    </p>
                  </div>
                  {selectedProduct ? (
                    <StatusBadge tone={toneFromCatalogReadiness(selectedProduct)}>
                      {sentenceFromCatalogReadiness(selectedProduct)}
                    </StatusBadge>
                  ) : null}
                </div>

                {selectedProduct ? (
                  <>
                    <div className="catalog-selection-hero">
                      {selectedProduct.imageUrl ? (
                        <button
                          type="button"
                          className="sourcing-thumb-button catalog-selection-thumb"
                          onClick={() => setPreviewImage({ src: selectedProduct.imageUrl as string, title: selectedProduct.name })}
                          aria-label={`Ampliar imagen de ${selectedProduct.name}`}
                        >
                          <img className="sourcing-thumb-media" src={selectedProduct.imageUrl} alt={selectedProduct.name} loading="lazy" />
                          <span className="sourcing-thumb-caption">Ampliar</span>
                        </button>
                      ) : (
                        <div className="sourcing-thumb-placeholder catalog-selection-thumb catalog-selection-placeholder">
                          <span>Sin imagen</span>
                        </div>
                      )}

                      <div className="catalog-selection-copy">
                        <div className="button-cluster catalog-selection-badges">
                          <StatusBadge tone="info">{selectedProduct.sku}</StatusBadge>
                          <StatusBadge tone="neutral">{readCatalogSourceLabel(selectedProduct)}</StatusBadge>
                          <StatusBadge tone={toneFromCatalogReadiness(selectedProduct)}>{badgeLabelFromCatalogReadiness(selectedProduct)}</StatusBadge>
                        </div>
                        <h3 className="catalog-selection-title" title={selectedProduct.name}>
                          {selectedProduct.name}
                        </h3>
                        {selectedProduct.supplierUrl ? (
                          <a
                            className="muted-text muted-link catalog-selection-supplier"
                            href={selectedProduct.supplierUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={readCatalogSupplierLabel(selectedProduct)}
                          >
                            {readCatalogSupplierLabel(selectedProduct)}
                          </a>
                        ) : (
                          <p className="muted-text catalog-selection-supplier" title={readCatalogSupplierLabel(selectedProduct)}>
                            {readCatalogSupplierLabel(selectedProduct)}
                          </p>
                        )}
                        <p className="muted-text catalog-selection-note" title={buildCatalogSupportCopy(selectedProduct)}>
                          {buildCatalogSupportCopy(selectedProduct)}
                        </p>
                        <div className="tag-row sourcing-list-tags catalog-selection-tags">
                          {selectedProduct.alibabaProductId ? <span className="tag-pill">Alibaba ID {selectedProduct.alibabaProductId}</span> : null}
                          {visibleCatalogTags(selectedProduct).map((tag) => (
                            <span key={`${selectedProduct.id}-selection-${tag}`} className="tag-pill">
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="button-cluster catalog-selection-links">
                          {selectedProduct.sourceUrl ? (
                            <a className="ghost-button" href={selectedProduct.sourceUrl} target="_blank" rel="noreferrer">
                              Abrir ficha
                            </a>
                          ) : null}
                          <Link className="ghost-button" to="/productos">
                            Ir a Productos
                          </Link>
                        </div>
                      </div>
                    </div>

                    <div className="sourcing-inline-metrics catalog-selection-metrics">
                      <div>
                        <span>Producto usado</span>
                        <strong>{formatCurrency(selectedProductUnitCost)}</strong>
                      </div>
                      <div>
                        <span>MOQ base</span>
                        <strong>{selectedProduct.defaultMinimumOrderQuantity.toLocaleString("es-CO")} uds</strong>
                      </div>
                      <div>
                        <span>Tramo activo</span>
                        <strong>{selectedProductPriceTier?.ladderLabel ? selectedProductPriceTier.ladderLabel : "Base"}</strong>
                      </div>
                      <div>
                        <span>Unitario total</span>
                        <strong>{formatCurrency(selectedCombinedUnitCost)}</strong>
                      </div>
                    </div>

                    {selectedProduct.priceTiers.length > 0 ? (
                      <div className="tag-row sourcing-list-tags">
                        {selectedProduct.priceTiers.slice(0, 4).map((tier) => (
                          <span key={`${selectedProduct.id}-${tier.ladderLabel}`} className="tag-pill">
                            {tier.ladderLabel}: {formatCurrency(tier.unitPrice)}
                          </span>
                        ))}
                        {selectedProduct.priceTiers.length > 4 ? (
                          <span className="tag-pill">+{selectedProduct.priceTiers.length - 4} mas</span>
                        ) : null}
                      </div>
                    ) : null}

                    <p className="muted-text catalog-selection-pricing-copy">
                      {selectedProductPriceTier?.ladderLabel
                        ? `Para ${selectedQuantityNumber.toLocaleString("es-CO")} uds tomaremos el tramo ${selectedProductPriceTier.ladderLabel}.`
                        : `Tomaremos el costo base para ${selectedQuantityNumber.toLocaleString("es-CO")} uds.`}
                    </p>
                  </>
                ) : (
                  <div className="catalog-picker-selection-empty">
                    <p className="muted-text">
                      Revisa las tarjetas del catalogo, compara imagen, SKU, proveedor y costo base, y luego selecciona
                      la referencia correcta antes de cotizar.
                    </p>
                  </div>
                )}

                <div className="catalog-selection-order-panel">
                  <label className="field-group">
                    <span>Unidades para cotizar</span>
                    <input
                      type="number"
                      min="1"
                      value={selectedQuantity}
                      onChange={(event) => setSelectedQuantity(event.target.value)}
                      disabled={!canManage || addingProduct || !selectedProduct}
                      required
                    />
                  </label>

                  <label className="field-group">
                    <span>Envio unitario</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={selectedShippingUnitCost}
                      onChange={(event) => setSelectedShippingUnitCost(event.target.value)}
                      disabled={!canManage || addingProduct || !selectedProduct}
                    />
                  </label>

                  <div className="catalog-product-meta">
                    <span>Costo usado para cotizar</span>
                    <strong>
                      {selectedProduct
                        ? formatCurrency(selectedCombinedUnitCost)
                        : "Selecciona un producto"}
                    </strong>
                    <p className="muted-text">
                      {selectedProduct
                        ? `${selectedProductPriceTier?.ladderLabel ? `Producto ${formatCurrency(selectedProductUnitCost)} en tramo ${selectedProductPriceTier.ladderLabel}` : `Producto ${formatCurrency(selectedProductUnitCost)} con MOQ base ${selectedProduct.defaultMinimumOrderQuantity.toLocaleString("es-CO")} uds`}${
                            selectedShippingUnitCostNumber > 0 ? ` + envio ${formatCurrency(selectedShippingUnitCostNumber)} por unidad` : ""
                          }`
                        : "Si aun no existe la referencia, primero creala en Productos."}
                    </p>
                  </div>

                  <div className="button-cluster catalog-picker-actions">
                    <button type="submit" className="primary-button" disabled={!canManage || addingProduct || !selectedProduct}>
                      {addingProduct ? "Agregando..." : "Agregar a cotizacion"}
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </form>

        {feedback ? <FeedbackBanner tone={feedback.tone} message={feedback.message} /> : null}
        <p className="muted-text">
          Flujo rapido: registra el producto en <Link to="/productos">Productos</Link>, agregalo aqui a la lista, ajusta unidades y luego cambia el estado a
          <strong> Cotizado</strong> cuando tengas respuesta del proveedor.
        </p>

        <div className="cost-summary-strip">
          <div>
            <span>Productos en lista</span>
            <strong>{totals.totalItems}</strong>
          </div>
          <div>
            <span>Unidades objetivo</span>
            <strong>{totals.totalUnits.toLocaleString("es-CO")} uds</strong>
          </div>
          <div>
            <span>Envio estimado</span>
            <strong>{formatCurrency(totals.shippingSubtotal)}</strong>
          </div>
          <div>
            <span>Total estimado</span>
            <strong>{formatCurrency(totals.estimatedSubtotal)}</strong>
          </div>
          <div>
            <span>Cotizados</span>
            <strong>{totals.quotedItems}</strong>
          </div>
        </div>
      </section>

      {formOpen && canManage ? (
        <section ref={formSectionRef} className="panel entity-form-panel">
          <form className="entity-form" onSubmit={handleFormSubmit}>
            <div className="form-header-row">
              <SectionHeader
                eyebrow={editingId ? "Editar cotizacion" : "Ajuste manual"}
                title={editingId ? "Ajustar linea de cotizacion" : "Ajustar producto a cotizar"}
                description="Aqui puedes corregir cantidad objetivo, costo preliminar, proveedor, links o notas sin alterar la referencia original guardada en Productos."
              />
              <button type="button" className="ghost-button" onClick={closeForm}>
                Cancelar
              </button>
            </div>

            <div className="form-grid form-grid-two">
              <label className="field-group form-grid-full">
                <span>Producto</span>
                <input
                  ref={productFieldRef}
                  value={formValues.productTitle}
                  onChange={(event) => handleFieldChange("productTitle", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Proveedor</span>
                <input
                  value={formValues.supplierName}
                  onChange={(event) => handleFieldChange("supplierName", event.target.value)}
                  placeholder="Nombre del proveedor"
                />
              </label>
              <label className="field-group">
                <span>Categoria</span>
                <input
                  value={formValues.category}
                  onChange={(event) => handleFieldChange("category", event.target.value)}
                />
              </label>
              <label className="field-group form-grid-full">
                <span>Link de producto</span>
                <input
                  type="url"
                  value={formValues.sourceUrl}
                  onChange={(event) => handleFieldChange("sourceUrl", event.target.value)}
                  placeholder="https://..."
                />
              </label>
              <label className="field-group form-grid-full">
                <span>Imagen</span>
                <input
                  type="url"
                  value={formValues.imageUrl}
                  onChange={(event) => handleFieldChange("imageUrl", event.target.value)}
                  placeholder="https://..."
                />
              </label>
              <label className="field-group">
                <span>Unidades objetivo</span>
                <input
                  type="number"
                  min="1"
                  value={formValues.quantity}
                  onChange={(event) => handleFieldChange("quantity", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>MOQ</span>
                <input
                  type="number"
                  min="1"
                  value={formValues.moq}
                  onChange={(event) => handleFieldChange("moq", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Costo unitario estimado</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formValues.estimatedUnitCost}
                  onChange={(event) => handleFieldChange("estimatedUnitCost", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Envio unitario</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={formValues.shippingUnitCost}
                  onChange={(event) => handleFieldChange("shippingUnitCost", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Moneda</span>
                <input
                  value={formValues.currency}
                  maxLength={3}
                  onChange={(event) => handleFieldChange("currency", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Incoterm preliminar</span>
                <input
                  value={formValues.incoterm}
                  onChange={(event) => handleFieldChange("incoterm", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Lead time estimado</span>
                <input
                  type="number"
                  min="0"
                  value={formValues.leadTimeDays}
                  onChange={(event) => handleFieldChange("leadTimeDays", event.target.value)}
                  required
                />
              </label>
              <label className="field-group">
                <span>Estado</span>
                <select
                  value={formValues.status}
                  onChange={(event) => handleFieldChange("status", event.target.value)}
                >
                  <option value="researching">Pendiente de cotizar</option>
                  <option value="quoted">Cotizado</option>
                  <option value="sample_requested">Muestra solicitada</option>
                  <option value="ready">Listo para ordenar</option>
                  <option value="discarded">Descartado</option>
                </select>
              </label>
              <label className="field-group form-grid-full">
                <span>Notas</span>
                <textarea
                  value={formValues.notes}
                  onChange={(event) => handleFieldChange("notes", event.target.value)}
                  placeholder="Variantes, color, empaque, dudas para el proveedor, condiciones..."
                />
              </label>
            </div>

            <div className="form-action-row">
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Guardando..." : editingId ? "Guardar cambios" : "Agregar producto"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="panel content-panel">
        <div className="toolbar-row">
          <input
            className="search-input"
            type="search"
            placeholder="Buscar por producto, proveedor, estado o notas"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <StatusBadge tone={result ? "success" : "neutral"}>{result ? "lista actual" : "cargando"}</StatusBadge>
        </div>
      </section>

      <section className="product-grid">
        {filteredItems.length > 0 ? (
          filteredItems.map((item) => (
            <article key={item.id} className="panel product-card sourcing-list-card">
              <div className="sourcing-list-shell">
                {item.imageUrl ? (
                  <button
                    type="button"
                    className="sourcing-thumb-button"
                    onClick={() => setPreviewImage({ src: item.imageUrl as string, title: item.productTitle })}
                    aria-label={`Ampliar imagen de ${item.productTitle}`}
                  >
                    <img className="sourcing-thumb-media" src={item.imageUrl} alt={item.productTitle} loading="lazy" />
                    <span className="sourcing-thumb-caption">Ampliar</span>
                  </button>
                ) : (
                  <div className="sourcing-thumb-placeholder">
                    <span>Sin imagen</span>
                  </div>
                )}

                <div className="sourcing-list-content">
                  <div className="supplier-card-header sourcing-list-header">
                    <div>
                      <p className="eyebrow">{item.category}</p>
                      {item.sourceUrl ? (
                        <a className="card-link" href={item.sourceUrl} target="_blank" rel="noreferrer">
                          <h3>{item.productTitle}</h3>
                        </a>
                      ) : (
                        <h3>{item.productTitle}</h3>
                      )}
                      {resolveSupplierUrl(item) ? (
                        <a className="muted-text muted-link" href={resolveSupplierUrl(item) ?? undefined} target="_blank" rel="noreferrer">
                          {item.supplierName || readHostname(item.sourceUrl)}
                        </a>
                      ) : (
                        <p className="muted-text">{item.supplierName || readHostname(item.sourceUrl)}</p>
                      )}
                    </div>
                    <div className="button-cluster sourcing-status-cluster">
                      <StatusBadge tone={toneFromSourcingStatus(item.status)}>
                        {sentenceFromSourcingStatus(item.status)}
                      </StatusBadge>
                      <StatusBadge tone={toneFromConfidence(item.confidence)}>
                        {sentenceFromConfidence(item.confidence)}
                      </StatusBadge>
                    </div>
                  </div>

                  <div className="sourcing-inline-metrics">
                    <div>
                      <span>Objetivo</span>
                      <strong>{item.quantity.toLocaleString("es-CO")} uds</strong>
                    </div>
                    <div>
                      <span>Producto unitario</span>
                      <strong>{formatCurrency(item.estimatedUnitCost)}</strong>
                    </div>
                    <div>
                      <span>Envio unitario</span>
                      <strong>{formatCurrency(item.shippingUnitCost)}</strong>
                    </div>
                    <div>
                      <span>Total estimado</span>
                      <strong>{formatCurrency(estimateLineTotal(item))}</strong>
                    </div>
                  </div>

                  <div className="tag-row sourcing-list-tags">
                    <span className="tag-pill">MOQ {item.moq.toLocaleString("es-CO")} uds</span>
                    <span className="tag-pill">{item.incoterm}</span>
                    {item.extracted.matchedPriceTierLabel ? (
                      <span className="tag-pill">Tramo {item.extracted.matchedPriceTierLabel}</span>
                    ) : null}
                    {item.alibabaProductId ? <span className="tag-pill">Alibaba ID {item.alibabaProductId}</span> : null}
                  </div>

                  <div className="supplier-card-footer sourcing-list-footer">
                    <div className="button-cluster">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => setExpandedItemId((current) => (current === item.id ? null : item.id))}
                      >
                        {expandedItemId === item.id ? "Ocultar detalles" : "Ver detalles"}
                      </button>
                      {item.sourceUrl ? (
                        <a className="ghost-button" href={item.sourceUrl} target="_blank" rel="noreferrer">
                          Ver producto
                        </a>
                      ) : null}
                    </div>
                    <div className="button-cluster">
                      {canManage ? (
                        <button type="button" className="secondary-button" onClick={() => openEditForm(item)}>
                          Editar
                        </button>
                      ) : null}
                      {canManage ? (
                        <button type="button" className="ghost-button" onClick={() => handleDelete(item.id)}>
                          Eliminar
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              {expandedItemId === item.id ? (
                <div className="sourcing-details-panel">
                  <div className="sourcing-details-grid">
                    <div>
                      <span>Proveedor</span>
                      {resolveSupplierUrl(item) ? (
                        <a className="detail-link" href={resolveSupplierUrl(item) ?? undefined} target="_blank" rel="noreferrer">
                          <strong>{item.supplierName || "Por confirmar"}</strong>
                        </a>
                      ) : (
                        <strong>{item.supplierName || "Por confirmar"}</strong>
                      )}
                    </div>
                    <div>
                      <span>Dominio</span>
                      <strong>{item.sourceDomain ?? readHostname(item.sourceUrl)}</strong>
                    </div>
                    <div>
                      <span>Lead time</span>
                      <strong>{item.leadTimeDays} dias</strong>
                    </div>
                    <div>
                      <span>Envio unitario</span>
                      <strong>{formatCurrency(item.shippingUnitCost)}</strong>
                    </div>
                    <div>
                      <span>Moneda</span>
                      <strong>{item.currency}</strong>
                    </div>
                  </div>
                  {item.notes ? <p className="muted-text supplier-notes">{item.notes}</p> : null}
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <div className="panel empty-inline-state">
            {items.length === 0
              ? "Todavia no hay productos cargados para cotizar."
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
