import { Navigate, createBrowserRouter } from "react-router-dom";
import { AppShell } from "./AppShell";
import { RedirectIfAuthenticated, RequireAuth } from "../auth/RequireAuth";
import { DashboardPage } from "../pages/DashboardPage";
import { ProductsPage } from "../pages/ProductsPage";
import { ReportsPage } from "../pages/ReportsPage";
import { SourcingPage } from "../pages/SourcingPage";
import { SuppliersPage } from "../pages/SuppliersPage";
import { ImportOrdersPage } from "../pages/ImportOrdersPage";
import { LandedCostPage } from "../pages/LandedCostPage";
import { LoginPage } from "../pages/LoginPage";

export const router = createBrowserRouter([
  {
    path: "/login",
    element: (
      <RedirectIfAuthenticated>
        <LoginPage />
      </RedirectIfAuthenticated>
    ),
  },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "cotizaciones", element: <SourcingPage /> },
      { path: "por-cotizar", element: <Navigate to="/cotizaciones" replace /> },
      { path: "sourcing", element: <Navigate to="/cotizaciones" replace /> },
      { path: "proveedores", element: <SuppliersPage /> },
      { path: "productos", element: <ProductsPage /> },
      { path: "reportes", element: <ReportsPage /> },
      { path: "ordenes", element: <ImportOrdersPage /> },
      { path: "costo-importado", element: <LandedCostPage /> },
    ],
  },
]);
