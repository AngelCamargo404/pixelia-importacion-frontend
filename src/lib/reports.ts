import { formatCurrency } from "./formatters";
import type {
  ImportOrder,
  Product,
  ProductReportItem,
  ReportsOverview,
  SupplierReportItem,
  SummaryCard,
  UpcomingPaymentReportItem,
} from "./types";

type SupplierAccumulator = {
  supplierId: string | null;
  supplierName: string;
  totalUnits: number;
  totalCost: number;
  totalPaid: number;
  pendingPayment: number;
  orderCodes: Set<string>;
  productKeys: Set<string>;
};

type ProductAccumulator = {
  productId: string | null;
  sku: string;
  name: string;
  category: string;
  preferredSupplierName: string;
  totalUnits: number;
  totalCost: number;
  orderCodes: Set<string>;
  supplierNames: Set<string>;
};

function roundMetric(value: number) {
  return Number(value.toFixed(2));
}

function calculateItemTotals(items: Array<{ quantity: number; unitPrice: number }>) {
  return items.reduce(
    (summary, item) => ({
      totalUnits: summary.totalUnits + item.quantity,
      totalCost: summary.totalCost + item.quantity * item.unitPrice,
    }),
    { totalUnits: 0, totalCost: 0 },
  );
}

function averageUnitCost(totalCost: number, totalUnits: number) {
  if (totalUnits <= 0) {
    return 0;
  }

  return roundMetric(totalCost / totalUnits);
}

function buildSummaryCards(
  orders: ImportOrder[],
  supplierReports: SupplierReportItem[],
  productReports: ProductReportItem[],
  upcomingPayments: UpcomingPaymentReportItem[],
): SummaryCard[] {
  const totalCost = orders.reduce((total, order) => total + order.totalCost, 0);
  const totalPaid = orders.reduce((total, order) => total + order.totalPaid, 0);
  const pendingPayment = orders.reduce((total, order) => total + order.pendingPayment, 0);
  const totalUnits = orders.reduce((total, order) => total + order.totalUnits, 0);
  const paymentCoverage = totalCost > 0 ? Math.round((totalPaid / totalCost) * 100) : 0;

  return [
    {
      label: "Capital comprado",
      value: formatCurrency(totalCost),
      delta: `${orders.length} orden(es) activas`,
      tone: "neutral",
    },
    {
      label: "Pagado",
      value: formatCurrency(totalPaid),
      delta: `${paymentCoverage}% del capital cubierto`,
      tone: totalPaid > 0 ? "success" : "warning",
    },
    {
      label: "Saldo pendiente",
      value: formatCurrency(pendingPayment),
      delta: `${upcomingPayments.length} pago(s) programado(s)`,
      tone: pendingPayment > 0 ? "warning" : "success",
    },
    {
      label: "Costo unitario prom.",
      value: formatCurrency(averageUnitCost(totalCost, totalUnits)),
      delta: `${supplierReports.length} proveedor(es) / ${productReports.length} referencia(s)`,
      tone: "info",
    },
  ];
}

function buildSupplierReports(orders: ImportOrder[]): SupplierReportItem[] {
  const supplierMap = new Map<string, SupplierAccumulator>();

  orders.forEach((order) => {
    order.supplierGroups.forEach((group) => {
      const groupTotals = calculateItemTotals(group.items);
      const costShare = order.totalCost > 0 ? groupTotals.totalCost / order.totalCost : 0;
      const reportKey = group.supplierId ?? `manual:${group.supplierName.trim().toLowerCase()}`;
      const current = supplierMap.get(reportKey) ?? {
        supplierId: group.supplierId,
        supplierName: group.supplierName,
        totalUnits: 0,
        totalCost: 0,
        totalPaid: 0,
        pendingPayment: 0,
        orderCodes: new Set<string>(),
        productKeys: new Set<string>(),
      };

      current.totalUnits += groupTotals.totalUnits;
      current.totalCost += groupTotals.totalCost;
      current.totalPaid += order.totalPaid * costShare;
      current.pendingPayment += order.pendingPayment * costShare;
      current.orderCodes.add(order.code);

      group.items.forEach((item) => {
        current.productKeys.add(item.productId ?? item.sku.trim().toLowerCase());
      });

      supplierMap.set(reportKey, current);
    });
  });

  return [...supplierMap.values()]
    .map((supplier) => ({
      supplierId: supplier.supplierId,
      supplierName: supplier.supplierName,
      ordersCount: supplier.orderCodes.size,
      productsCount: supplier.productKeys.size,
      totalUnits: supplier.totalUnits,
      totalCost: roundMetric(supplier.totalCost),
      totalPaid: roundMetric(supplier.totalPaid),
      pendingPayment: roundMetric(supplier.pendingPayment),
      averageUnitCost: averageUnitCost(supplier.totalCost, supplier.totalUnits),
    }))
    .sort((left, right) => right.totalCost - left.totalCost);
}

function buildProductReports(orders: ImportOrder[], products: Product[]): ProductReportItem[] {
  const productById = new Map(products.map((product) => [product.id, product]));
  const productBySku = new Map(products.map((product) => [product.sku, product]));
  const productMap = new Map<string, ProductAccumulator>();

  orders.forEach((order) => {
    order.supplierGroups.forEach((group) => {
      group.items.forEach((item) => {
        const catalogProduct = (item.productId ? productById.get(item.productId) : undefined) ?? productBySku.get(item.sku);
        const reportKey = item.productId ?? `manual:${item.sku.trim().toLowerCase()}`;
        const current = productMap.get(reportKey) ?? {
          productId: item.productId,
          sku: item.sku,
          name: catalogProduct?.name ?? item.description,
          category: catalogProduct?.category ?? "Sin catalogo",
          preferredSupplierName: catalogProduct?.preferredSupplierName ?? "Sin sugerencia",
          totalUnits: 0,
          totalCost: 0,
          orderCodes: new Set<string>(),
          supplierNames: new Set<string>(),
        };

        current.totalUnits += item.quantity;
        current.totalCost += item.quantity * item.unitPrice;
        current.orderCodes.add(order.code);
        current.supplierNames.add(group.supplierName);

        productMap.set(reportKey, current);
      });
    });
  });

  return [...productMap.values()]
    .map((product) => ({
      productId: product.productId,
      sku: product.sku,
      name: product.name,
      category: product.category,
      supplierNames: [...product.supplierNames],
      ordersCount: product.orderCodes.size,
      totalUnits: product.totalUnits,
      totalCost: roundMetric(product.totalCost),
      averageUnitCost: averageUnitCost(product.totalCost, product.totalUnits),
      preferredSupplierName: product.preferredSupplierName,
    }))
    .sort((left, right) => right.totalCost - left.totalCost);
}

function buildUpcomingPayments(orders: ImportOrder[]): UpcomingPaymentReportItem[] {
  return orders
    .flatMap((order) =>
      order.payments
        .filter((payment) => payment.status === "scheduled")
        .map((payment) => ({
          orderCode: order.code,
          supplierName: order.supplierName,
          label: payment.label,
          dueDate: payment.dueDate,
          amount: payment.amount,
          status: payment.status,
        })),
    )
    .sort((left, right) => new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime());
}

export function buildReportsOverview(orders: ImportOrder[], products: Product[]): ReportsOverview {
  const activeOrders = orders.filter((order) => order.status !== "delivered");
  const supplierReports = buildSupplierReports(activeOrders);
  const productReports = buildProductReports(activeOrders, products);
  const upcomingPayments = buildUpcomingPayments(activeOrders);

  return {
    summaryCards: buildSummaryCards(activeOrders, supplierReports, productReports, upcomingPayments),
    supplierReports,
    productReports,
    upcomingPayments,
  };
}