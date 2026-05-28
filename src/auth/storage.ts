import type { AuthSession } from "../lib/types";

const AUTH_STORAGE_KEY = "pixelia.auth.session";

export function readStoredSession(): AuthSession | null {
  try {
    const value = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!value) {
      return null;
    }

    return JSON.parse(value) as AuthSession;
  } catch {
    return null;
  }
}

export function writeStoredSession(session: AuthSession) {
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}