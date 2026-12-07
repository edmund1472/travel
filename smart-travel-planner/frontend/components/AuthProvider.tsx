"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, fetchMe, type AuthResult } from "@/lib/api";
import {
  clearSession,
  parseSession,
  readRawSession,
  subscribeSession,
  writeSession,
  type SessionUser,
} from "@/lib/session";

type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "guest" }
  | { status: "signedIn"; user: SessionUser; token: string };

interface AuthContextValue {
  state: AuthState;
  signIn: (result: AuthResult) => void;
  continueAsGuest: () => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

const PUBLIC_PATHS = ["/login"];

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  // Reads the session from localStorage and re-renders whenever it changes. The server can't see
  // localStorage, so during server rendering the raw value is undefined and we show "loading".
  const raw = useSyncExternalStore(subscribeSession, readRawSession, () => undefined);

  const state = useMemo<AuthState>(() => {
    if (raw === undefined) return { status: "loading" };
    const session = parseSession(raw);
    if (!session) return { status: "signedOut" };
    if (session.kind === "guest") return { status: "guest" };
    return { status: "signedIn", user: session.user, token: session.token };
  }, [raw]);

  const token = state.status === "signedIn" ? state.token : null;

  // Check a restored token with the backend. Only a 401 means it's bad; if the backend is just
  // down, stay signed in.
  useEffect(() => {
    if (!token) return;
    fetchMe(token).catch((err) => {
      if (err instanceof ApiError && err.status === 401) clearSession();
    });
  }, [token]);

  const mustLogIn = state.status === "signedOut" && !PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (mustLogIn) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [mustLogIn, pathname, router]);

  const signIn = useCallback((result: AuthResult) => {
    writeSession({ kind: "user", token: result.token, user: result.user });
  }, []);

  const continueAsGuest = useCallback(() => {
    writeSession({ kind: "guest" });
  }, []);

  const signOut = useCallback(() => {
    // JWTs are stateless, so signing out just means forgetting the token on this device.
    clearSession();
    router.replace("/login");
  }, [router]);

  // Don't flash a protected page before we know who the visitor is.
  const hidePage = state.status === "loading" || mustLogIn;

  return (
    <AuthContext.Provider value={{ state, signIn, continueAsGuest, signOut }}>
      {hidePage ? <div className="min-h-screen bg-slate-950" /> : children}
    </AuthContext.Provider>
  );
}
