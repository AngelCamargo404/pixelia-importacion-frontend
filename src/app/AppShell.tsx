import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { StatusBadge } from "../components/StatusBadge";

const navigation = [
  { to: "/", label: "Resumen" },
  { to: "/cotizaciones", label: "Cotizaciones" },
  { to: "/proveedores", label: "Proveedores" },
  { to: "/productos", label: "Productos" },
  { to: "/reportes", label: "Reportes" },
  { to: "/ordenes", label: "Ordenes" },
  { to: "/costo-importado", label: "Costo importado" },
];

function sentenceFromUserRole(role: string) {
  switch (role) {
    case "admin":
      return "Administrador";
    case "operator":
      return "Operaciones";
    case "viewer":
      return "Consulta";
    default:
      return role;
  }
}

export function AppShell() {
  const navigate = useNavigate();
  const { logout, session, user } = useAuth();

  return (
    <div className="app-shell">
      <aside className="sidebar panel">
        <div className="sidebar-intro">
          <p className="eyebrow">Gestion administrativa</p>
          <h1 className="brand-title">Pixelia Importacion</h1>
          <p className="muted-text">
            Consola administrativa para importar desde China con proveedores, cantidades, costos y ordenes en un solo lugar.
          </p>
        </div>

        <nav className="sidebar-nav" aria-label="Principal">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive ? "nav-link nav-link-active" : "nav-link"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-card">
          <p className="sidebar-card-label">Siguiente integracion</p>
          <p className="sidebar-card-value">Alibaba</p>
          <p className="muted-text">
            Registra productos desde Alibaba y luego arma cotizaciones reales usando esas referencias guardadas.
          </p>
        </div>
      </aside>

      <main className="main-layout">
        <header className="topbar panel">
          <div className="topbar-copy">
            <p className="eyebrow">Administracion diaria</p>
            <h2 className="topbar-title">Proveedores, productos, reportes, ordenes, cantidades y costos</h2>
          </div>

          <div className="topbar-actions">
            <div className="session-cluster">
              <div className="session-chip-group">
                {session ? <StatusBadge tone="success">Cuenta activa</StatusBadge> : null}
                {user ? <StatusBadge tone="info">{sentenceFromUserRole(user.role)}</StatusBadge> : null}
              </div>
              {user ? (
                <div className="session-summary">
                  <strong>{user.name}</strong>
                  <span>{user.email}</span>
                </div>
              ) : null}
            </div>

            <button className="primary-button" type="button" onClick={() => navigate("/ordenes?mode=create")}>
              Nueva orden
            </button>
            <button className="ghost-button" type="button" onClick={logout}>
              Cerrar sesion
            </button>
          </div>
        </header>

        <Outlet />
      </main>
    </div>
  );
}
