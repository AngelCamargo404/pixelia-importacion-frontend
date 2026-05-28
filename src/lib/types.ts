export type StatusTone = "critical" | "warning" | "success" | "neutral" | "info";

export type UserRole = "admin" | "operator" | "viewer";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export type AuthSession = {
  token: string;
  user: AuthUser;
  source: "database" | "demo";
};

export type AuthStatus = "loading" | "anonymous" | "authenticated";

export type SummaryCard = {
  label: string;
  value: string;
  delta: string;
  tone: StatusTone;
};

export type ExceptionItem = {
  id: string;
  orderCode: string;
  title: string;
  detail: string;
  severity: "high" | "medium" | "low";
  owner: string;
};

export type MilestoneItem = {
  id: string;
  orderCode: string;
  label: string;
  date: string;
  status: "on-track" | "attention" | "blocked";
};

export type DashboardOverview = {
  heroTitle: string;
  heroSubtitle: string;
  nextAction: string;
  nextActionDetail: string;
  summaryCards: SummaryCard[];
  exceptions: ExceptionItem[];
  upcomingMilestones: MilestoneItem[];
  cashCommitted: string;
  nextPaymentLabel: string;
  onTrackRatio: string;
};

export type Supplier = {
  id: string;
  name: string;
  country: string;
  status: "approved" | "review" | "new";
  leadTimeDays: number;
  minimumOrderValue: number;
  unitPriceSample: number;
  tradeAssurance: boolean;
  tags: string[];
  notes: string;
};

export type SupplierPayload = Omit<Supplier, "id">;

export type Product = {
  id: string;
  sku: string;
  name: string;
  category: string;
  defaultUnitCost: number;
  defaultMinimumOrderQuantity: number;
  preferredSupplierId: string | null;
  preferredSupplierName: string;
  supplierUrl: string | null;
  sourceUrl: string | null;
  sourceDomain: string | null;
  alibabaProductId: string | null;
  imageUrl: string | null;
  priceTiers: ExtractedPriceTier[];
  tags: string[];
  notes: string;
};

export type ProductPayload = Omit<Product, "id" | "priceTiers"> & {
  priceTiers?: ExtractedPriceTier[];
};

export type BrowserCapturedProduct = {
  sourceUrl: string;
  sourceDomain: string | null;
  supplierUrl: string | null;
  alibabaProductId: string | null;
  productTitle: string;
  supplierName: string;
  imageUrl: string | null;
  description: string | null;
  moq: number | null;
  currency: string | null;
  price: number | null;
  matchedPriceTierLabel: string | null;
  priceTiers: ExtractedPriceTier[];
  capturedAt?: string;
};

export type SourcingItemSource = "link" | "manual";

export type SourcingItemStatus = "researching" | "quoted" | "sample_requested" | "ready" | "discarded";

export type SourcingItemConfidence = "extracted" | "partial" | "manual";

export type ExtractedPriceTier = {
  minQuantity: number;
  maxQuantity: number | null;
  unitPrice: number;
  priceText: string | null;
  ladderLabel: string;
};

export type SourcingItemExtractedMetadata = {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  priceText: string | null;
  canonicalUrl: string | null;
  siteName: string | null;
  matchedPriceTierLabel: string | null;
  priceTiers: ExtractedPriceTier[];
};

export type SourcingItem = {
  id: string;
  createdBy: string;
  source: SourcingItemSource;
  sourceUrl: string | null;
  supplierUrl: string | null;
  sourceDomain: string | null;
  alibabaProductId: string | null;
  productTitle: string;
  supplierName: string;
  imageUrl: string | null;
  category: string;
  quantity: number;
  moq: number;
  estimatedUnitCost: number;
  shippingUnitCost: number;
  currency: string;
  incoterm: string;
  leadTimeDays: number;
  status: SourcingItemStatus;
  confidence: SourcingItemConfidence;
  notes: string;
  extracted: SourcingItemExtractedMetadata;
  createdAt: string;
  updatedAt: string;
};

export type SourcingItemPayload = {
  sourceUrl: string | null;
  supplierUrl: string | null;
  productTitle: string;
  supplierName: string;
  imageUrl: string | null;
  category: string;
  quantity: number;
  moq: number;
  estimatedUnitCost: number;
  shippingUnitCost: number;
  currency: string;
  incoterm: string;
  leadTimeDays: number;
  status: SourcingItemStatus;
  notes: string;
  confidence?: SourcingItemConfidence;
  extracted?: SourcingItemExtractedMetadata;
};

export type ImportOrderItem = {
  productId: string | null;
  sku: string;
  description: string;
  quantity: number;
  unitPrice: number;
};

export type ImportOrderSupplierGroup = {
  supplierId: string | null;
  supplierName: string;
  items: ImportOrderItem[];
};

export type ImportOrderPaymentEntryStatus = "scheduled" | "paid";

export type ImportOrderPaymentStatus = "unpaid" | "partial" | "paid";

export type ImportOrderPayment = {
  id: string;
  label: string;
  amount: number;
  dueDate: string;
  status: ImportOrderPaymentEntryStatus;
  paidDate: string | null;
  notes: string;
};

export type ImportOrder = {
  id: string;
  code: string;
  supplierId: string | null;
  supplierName: string;
  supplierGroups: ImportOrderSupplierGroup[];
  status: "negotiation" | "sampling" | "production" | "in_transit" | "customs" | "delivered";
  riskLevel: "low" | "medium" | "high";
  incoterm: string;
  originPort: string;
  destinationPort: string;
  cargoReadyDate: string;
  etaDate: string;
  totalUnits: number;
  totalCost: number;
  payments: ImportOrderPayment[];
  totalPaid: number;
  pendingPayment: number;
  paymentStatus: ImportOrderPaymentStatus;
  missingDocuments: string[];
  items: ImportOrderItem[];
};

export type ImportOrderPayload = {
  code: string;
  supplierGroups: Array<{
    supplierId: string | null;
    supplierName?: string;
    items: Array<{
      productId: string | null;
      sku: string;
      description: string;
      quantity: number;
      unitPrice: number;
    }>;
  }>;
  status: ImportOrder["status"];
  riskLevel: ImportOrder["riskLevel"];
  incoterm: string;
  originPort: string;
  destinationPort: string;
  cargoReadyDate: string;
  etaDate: string;
  payments: Array<{
    id: string;
    label: string;
    amount: number;
    dueDate: string;
    status: ImportOrderPaymentEntryStatus;
    paidDate: string | null;
    notes: string;
  }>;
  missingDocuments: string[];
};

export type SupplierReportItem = {
  supplierId: string | null;
  supplierName: string;
  ordersCount: number;
  productsCount: number;
  totalUnits: number;
  totalCost: number;
  totalPaid: number;
  pendingPayment: number;
  averageUnitCost: number;
};

export type ProductReportItem = {
  productId: string | null;
  sku: string;
  name: string;
  category: string;
  supplierNames: string[];
  ordersCount: number;
  totalUnits: number;
  totalCost: number;
  averageUnitCost: number;
  preferredSupplierName: string;
};

export type UpcomingPaymentReportItem = {
  orderCode: string;
  supplierName: string;
  label: string;
  dueDate: string;
  amount: number;
  status: ImportOrderPaymentEntryStatus;
};

export type ReportsOverview = {
  summaryCards: SummaryCard[];
  supplierReports: SupplierReportItem[];
  productReports: ProductReportItem[];
  upcomingPayments: UpcomingPaymentReportItem[];
};

export type AlibabaOpportunityModule = "suppliers" | "products" | "import-orders" | "reports";

export type AlibabaOpportunityImpact = "high" | "medium";

export type AlibabaOpportunityStatus = "ready-now" | "oauth-required" | "phase-two";

export type AlibabaConnectionState =
  | "not_connected"
  | "connected"
  | "expiring_soon"
  | "expired"
  | "reconnect_required"
  | "error";

export type AlibabaConnectionStatus = {
  providerName: string;
  state: AlibabaConnectionState;
  connected: boolean;
  canAuthorize: boolean;
  needsReconnect: boolean;
  account: string | null;
  memberId: string | null;
  companyName: string | null;
  scopes: string[];
  tokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  expiresInSeconds: number | null;
  lastConnectedAt: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
};

export type AlibabaOpportunity = {
  id: string;
  title: string;
  module: AlibabaOpportunityModule;
  impact: AlibabaOpportunityImpact;
  status: AlibabaOpportunityStatus;
  summary: string;
  outcomes: string[];
};

export type AlibabaIntegrationOverview = {
  providerName: string;
  configured: boolean;
  oauthReady: boolean;
  tokenExchangeReady: boolean;
  callbackUrl: string;
  apiGatewayUrl: string;
  authUrl: string | null;
  missingConfiguration: string[];
  connection: AlibabaConnectionStatus;
  prerequisites: string[];
  notes: string[];
  opportunities: AlibabaOpportunity[];
};

export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  name: string;
  email: string;
  password: string;
};

export type CostScenario = {
  id: string;
  label: string;
  incoterm: string;
  freightMode: string;
  productCost: number;
  logisticsCost: number;
  dutiesAndTaxes: number;
  localCosts: number;
  landedUnitCost: number;
  targetMargin: string;
};

export type DataSource = "api" | "demo";

export type ApiResult<T> = {
  data: T;
  source: DataSource;
};
