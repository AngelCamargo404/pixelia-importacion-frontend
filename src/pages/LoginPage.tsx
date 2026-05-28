import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { FeedbackBanner } from "../components/FeedbackBanner";
import { getErrorMessage } from "../lib/api";

type AuthMode = "login" | "register";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, status } = useAuth();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const redirectTo =
    typeof location.state === "object" &&
    location.state !== null &&
    "from" in location.state &&
    typeof location.state.from === "string"
      ? location.state.from
      : "/";

  useEffect(() => {
    if (status === "authenticated") {
      navigate(redirectTo, { replace: true });
    }
  }, [navigate, redirectTo, status]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (mode === "register") {
      if (!name.trim()) {
        setErrorMessage("Ingresa un nombre para crear la cuenta.");
        return;
      }

      if (password !== confirmPassword) {
        setErrorMessage("Las contrasenas no coinciden.");
        return;
      }
    }

    setPending(true);
    setErrorMessage(null);

    try {
      if (mode === "register") {
        await register(name.trim(), email, password);
      } else {
        await login(email, password);
      }

      navigate(redirectTo, { replace: true });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setPending(false);
    }
  }

  function handleModeChange(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage(null);

    if (nextMode === "login") {
      setName("");
      setConfirmPassword("");
    }
  }

  return (
    <div className="auth-screen">
      <section className="auth-panel panel">
        <div>
          <p className="eyebrow">{mode === "login" ? "Acceso seguro" : "Primer acceso"}</p>
          <h1>{mode === "login" ? "Entra a Pixelia Importacion" : "Crea tu cuenta de acceso"}</h1>
          <p className="muted-text">
            {mode === "login"
              ? "Ingresa con tu cuenta para gestionar proveedores, productos y ordenes con la informacion real del sistema."
              : "Si aun no existe una cuenta creada, registrate aqui para empezar a operar."}
          </p>
        </div>

        <div className="auth-mode-switch" role="tablist" aria-label="Modo de acceso">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "auth-mode-button auth-mode-button-active" : "auth-mode-button"}
            onClick={() => handleModeChange("login")}
          >
            Ingresar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "auth-mode-button auth-mode-button-active" : "auth-mode-button"}
            onClick={() => handleModeChange("register")}
          >
            Crear cuenta
          </button>
        </div>

        {errorMessage ? <FeedbackBanner tone="error" message={errorMessage} /> : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "register" ? (
            <label className="field-group">
              <span>Nombre completo</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            </label>
          ) : null}

          <label className="field-group">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="field-group">
            <span>Contrasena</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
            />
          </label>

          {mode === "register" ? (
            <label className="field-group">
              <span>Confirmar contrasena</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
          ) : null}

          <button className="primary-button auth-submit" type="submit" disabled={pending}>
            {pending ? (mode === "register" ? "Creando cuenta..." : "Ingresando...") : mode === "register" ? "Crear cuenta" : "Ingresar"}
          </button>
        </form>

        {mode === "login" ? (
          <div className="auth-note-card panel">
            <p className="eyebrow">Tu acceso</p>
            <h2>Usa tu usuario real</h2>
            <p className="muted-text auth-helper-copy">
              Si ya existe una cuenta, entra con tu correo y contrasena. Si es la primera vez, puedes crearla desde esta misma pantalla.
            </p>
          </div>
        ) : (
          <div className="auth-note-card panel">
            <p className="eyebrow">Alta inicial</p>
            <h2>Como se asignan los permisos</h2>
            <p className="muted-text auth-helper-copy">
              La primera cuenta creada tiene control total. Las siguientes quedan listas para trabajar en el dia a dia sin acceso a eliminaciones sensibles.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
