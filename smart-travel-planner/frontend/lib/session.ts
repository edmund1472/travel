/**
 * Where the login state lives in the browser. localStorage survives page reloads and browser
 * restarts, so neither signed-in users nor guests have to log in again on every visit.
 */
export interface SessionUser {
  id: number;
  email: string;
}

export type StoredSession = { kind: "user"; token: string; user: SessionUser } | { kind: "guest" };

const KEY = "skyward.session";
const CHANGE_EVENT = "skyward:session";

// Fallback for when localStorage is blocked: the session then only lasts until the page reloads.
let memory: string | null = null;

/** The stored session as a raw string, so React can cheaply tell whether it changed. */
export function readRawSession(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

export function parseSession(raw: string | null): StoredSession | null {
  try {
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function readSession() {
  return parseSession(readRawSession());
}

function store(raw: string | null) {
  memory = raw;
  try {
    if (raw === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, raw);
  } catch {}
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function writeSession(session: StoredSession) {
  store(JSON.stringify(session));
}

export function clearSession() {
  store(null);
}

/** Calls onChange when the session changes in this tab or another one (the "storage" event). */
export function subscribeSession(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function sessionToken() {
  const session = readSession();
  return session?.kind === "user" ? session.token : null;
}
