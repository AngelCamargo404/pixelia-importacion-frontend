import { readStoredSession } from "../auth/storage";
import {
  demoAlibabaIntegrationOverview,
} from "../data/demo-data";
import type {
  ApiResult,
  AlibabaConnectionStatus,
  AlibabaIntegrationOverview,
  AuthSession,
  AuthUser,
  BrowserCapturedProduct,
  DashboardOverview,
  ImportOrder,
  ImportOrderPayload,
  LoginPayload,
  Product,
  ProductPayload,
  RegisterPayload,
  ReportsOverview,
  SourcingItem,
  SourcingItemPayload,
  Supplier,
  SupplierPayload,
} from "./types";

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const apiBaseUrl = configuredBaseUrl || "http://localhost:4000/api";

export class ApiError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
  }
}

type RequestOptions = {
  skipAuth?: boolean;
  authToken?: string;
};

function resolveToken(skipAuth?: boolean, authToken?: string) {
  if (skipAuth) {
    return authToken;
  }

  return authToken ?? readStoredSession()?.token;
}

async function requestJson<T>(path: string, init: RequestInit = {}, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = resolveToken(options.skipAuth, options.authToken);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers,
  });

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload && typeof payload.message === "string"
        ? payload.message
        : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

function shouldFallback(error: unknown) {
  return !(error instanceof ApiError && (error.statusCode === 401 || error.statusCode === 403));
}

export function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Ha ocurrido un error inesperado.";
}

function createApiResult<T>(data: T): ApiResult<T> {
  return {
    data,
    source: "api",
  };
}

export async function loginRequest(payload: LoginPayload): Promise<AuthSession> {
  return requestJson<AuthSession>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  }, { skipAuth: true });
}

export async function registerRequest(payload: RegisterPayload): Promise<AuthSession> {
  return requestJson<AuthSession>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  }, { skipAuth: true });
}

export async function getCurrentSessionUser(token: string): Promise<AuthUser> {
  return requestJson<AuthUser>("/auth/me", {
    method: "GET",
  }, { skipAuth: true, authToken: token });
}

export async function getDashboardOverview(): Promise<ApiResult<DashboardOverview>> {
  const data = await requestJson<DashboardOverview>("/dashboard/overview");
  return createApiResult(data);
}

export async function getAlibabaIntegrationOverview(): Promise<ApiResult<AlibabaIntegrationOverview>> {
  try {
    const data = await requestJson<AlibabaIntegrationOverview>("/alibaba/overview");
    return { data, source: "api" };
  } catch (error) {
    if (!shouldFallback(error)) {
      throw error;
    }

    return { data: demoAlibabaIntegrationOverview, source: "demo" };
  }
}

export async function getAlibabaAuthorizeUrl(returnTo?: string) {
  const query = new URLSearchParams();
  if (returnTo?.trim()) {
    query.set("returnTo", returnTo.trim());
  }

  const queryString = query.toString();
  return requestJson<{ authUrl: string; state: string | null }>(
    `/alibaba/oauth/authorize-url${queryString ? `?${queryString}` : ""}`,
  );
}

export async function testAlibabaConnection(): Promise<AlibabaConnectionStatus> {
  return requestJson<AlibabaConnectionStatus>("/alibaba/connection/test", {
    method: "POST",
  });
}

export async function getSuppliers(): Promise<ApiResult<Supplier[]>> {
  const data = await requestJson<Supplier[]>("/suppliers");
  return createApiResult(data);
}

export async function getImportOrders(): Promise<ApiResult<ImportOrder[]>> {
  const data = await requestJson<ImportOrder[]>("/import-orders");
  return createApiResult(data);
}

export async function getProducts(): Promise<ApiResult<Product[]>> {
  const data = await requestJson<Product[]>("/products");
  return createApiResult(data);
}

export async function getSourcingItems(): Promise<ApiResult<SourcingItem[]>> {
  const data = await requestJson<SourcingItem[]>("/sourcing-items");
  return createApiResult(data);
}

export async function getReportsOverview(): Promise<ApiResult<ReportsOverview>> {
  const data = await requestJson<ReportsOverview>("/reports/overview");
  return createApiResult(data);
}

export async function createSupplier(payload: SupplierPayload): Promise<Supplier> {
  return requestJson<Supplier>("/suppliers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateSupplier(id: string, payload: Partial<SupplierPayload>): Promise<Supplier> {
  return requestJson<Supplier>(`/suppliers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteSupplier(id: string): Promise<void> {
  await requestJson<void>(`/suppliers/${id}`, {
    method: "DELETE",
  });
}

export async function createProduct(payload: ProductPayload): Promise<Product> {
  return requestJson<Product>("/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createProductFromLink(url: string): Promise<Product> {
  return requestJson<Product>("/products/from-link", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function createProductFromBrowserCapture(payload: BrowserCapturedProduct): Promise<Product> {
  return requestJson<Product>("/products/from-browser-capture", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProduct(id: string, payload: Partial<ProductPayload>): Promise<Product> {
  return requestJson<Product>(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteProduct(id: string): Promise<void> {
  await requestJson<void>(`/products/${id}`, {
    method: "DELETE",
  });
}

export async function createSourcingItemFromLink(url: string): Promise<SourcingItem> {
  return requestJson<SourcingItem>("/sourcing-items/from-link", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export async function createSourcingItem(payload: SourcingItemPayload): Promise<SourcingItem> {
  return requestJson<SourcingItem>("/sourcing-items", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateSourcingItem(id: string, payload: Partial<SourcingItemPayload>): Promise<SourcingItem> {
  return requestJson<SourcingItem>(`/sourcing-items/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteSourcingItem(id: string): Promise<void> {
  await requestJson<void>(`/sourcing-items/${id}`, {
    method: "DELETE",
  });
}

export async function createImportOrder(payload: ImportOrderPayload): Promise<ImportOrder> {
  return requestJson<ImportOrder>("/import-orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateImportOrder(code: string, payload: Partial<ImportOrderPayload>): Promise<ImportOrder> {
  return requestJson<ImportOrder>(`/import-orders/${code}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteImportOrder(code: string): Promise<void> {
  await requestJson<void>(`/import-orders/${code}`, {
    method: "DELETE",
  });
}
