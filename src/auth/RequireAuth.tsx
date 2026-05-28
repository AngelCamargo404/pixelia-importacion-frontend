import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";

type AuthBoundaryProps = {
  children: React.ReactNode;
};

export function RequireAuth({ children }: AuthBoundaryProps) {
  const location = useLocation();
  const { status } = useAuth();

  if (status === "loading") {
    return (
      <div className="auth-screen">
        <div className="auth-panel panel auth-panel-loading">
          <p className="eyebrow">Cargando sesion</p>
          <h1>Validando acceso al control tower</h1>
          <p className="muted-text">Estamos comprobando tu sesion antes de abrir proveedores, ordenes y excepciones.</p>
        </div>
      </div>
    );
  }

  if (status === "anonymous") {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return <>{children}</>;
}

export function RedirectIfAuthenticated({ children }: AuthBoundaryProps) {
  const { status } = useAuth();

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}