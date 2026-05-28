import { createContext, useContext, useMemo, useEffect, useState } from "react";
import { clearStoredSession, readStoredSession, writeStoredSession } from "./storage";
import { getCurrentSessionUser, loginRequest, registerRequest } from "../lib/api";
import type { AuthSession, AuthStatus } from "../lib/types";

type AuthContextValue = {
  status: AuthStatus;
  session: AuthSession | null;
  user: AuthSession["user"] | null;
  login: (email: string, password: string) => Promise<AuthSession>;
  register: (name: string, email: string, password: string) => Promise<AuthSession>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = {
  children: React.ReactNode;
};

function readInitialSession() {
  return readStoredSession();
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<AuthSession | null>(() => readInitialSession());
  const [status, setStatus] = useState<AuthStatus>(() => (readInitialSession() ? "loading" : "anonymous"));

  useEffect(() => {
    let mounted = true;

    if (!session || status !== "loading") {
      return () => {
        mounted = false;
      };
    }

    getCurrentSessionUser(session.token)
      .then((user) => {
        if (!mounted) {
          return;
        }

        const nextSession = { ...session, user };
        setSession(nextSession);
        writeStoredSession(nextSession);
        setStatus("authenticated");
      })
      .catch(() => {
        if (!mounted) {
          return;
        }

        clearStoredSession();
        setSession(null);
        setStatus("anonymous");
      });

    return () => {
      mounted = false;
    };
  }, [session, status]);

  async function login(email: string, password: string) {
    const nextSession = await loginRequest({ email, password });
    setSession(nextSession);
    writeStoredSession(nextSession);
    setStatus("authenticated");
    return nextSession;
  }

  async function register(name: string, email: string, password: string) {
    const nextSession = await registerRequest({ name, email, password });
    setSession(nextSession);
    writeStoredSession(nextSession);
    setStatus("authenticated");
    return nextSession;
  }

  function logout() {
    clearStoredSession();
    setSession(null);
    setStatus("anonymous");
  }

  const value = useMemo<AuthContextValue>(() => ({
    status,
    session,
    user: session?.user ?? null,
    login,
    register,
    logout,
  }), [session, status]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}