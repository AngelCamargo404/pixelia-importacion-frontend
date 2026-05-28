export function formatCurrency(value: number) {
  const minimumFractionDigits = Number.isInteger(value) ? 0 : 2;

  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("es-CO", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function sentenceFromStatus(value: string) {
  switch (value) {
    case "negotiation":
      return "negociacion";
    case "sampling":
      return "muestras";
    case "production":
      return "produccion";
    case "in_transit":
      return "en transito";
    case "customs":
      return "aduana";
    case "delivered":
      return "entregada";
    default:
      return value.split("_").join(" ");
  }
}

export function sentenceFromPaymentStatus(value: string) {
  switch (value) {
    case "unpaid":
      return "sin pagar";
    case "partial":
      return "pago parcial";
    case "paid":
      return "pagado";
    default:
      return value;
  }
}

export function sentenceFromSupplierStatus(value: string) {
  switch (value) {
    case "approved":
      return "aprobado";
    case "review":
      return "en revision";
    case "new":
      return "nuevo";
    default:
      return value;
  }
}

export function sentenceFromRiskLevel(value: string) {
  switch (value) {
    case "high":
      return "alto";
    case "medium":
      return "medio";
    case "low":
      return "bajo";
    default:
      return value;
  }
}

export function sentenceFromSeverity(value: string) {
  switch (value) {
    case "high":
      return "alta";
    case "medium":
      return "media";
    case "low":
      return "baja";
    default:
      return value;
  }
}

export function sentenceFromMilestoneStatus(value: string) {
  switch (value) {
    case "blocked":
      return "bloqueado";
    case "attention":
      return "atencion";
    case "on-track":
      return "en curso";
    default:
      return value;
  }
}
