import type { Flight } from "./api";

/**
 * Search results only live in the results page's memory, so the details page reads the
 * selected flight from localStorage (re-searching would cost a SerpAPI credit).
 * localStorage rather than sessionStorage so "open in new tab" works too.
 */
const KEY = "skyward:viewed-flights";
const MAX_FLIGHTS = 50;

function readAll(): Record<string, Flight> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function rememberFlight(flight: Flight) {
  try {
    const entries = Object.entries(readAll()).filter(([id]) => id !== flight.id);
    // Oldest first, so trimming the front keeps the most recently viewed flights.
    entries.push([flight.id, flight]);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(entries.slice(-MAX_FLIGHTS))));
  } catch {
    // Storage full or blocked: the details page will show its "search again" message.
  }
}

export function flightUrl(flight: Flight, itineraryId?: number) {
  const params = new URLSearchParams({ id: flight.id });
  if (itineraryId) params.set("itinerary", String(itineraryId));
  return `/flight?${params.toString()}`;
}

/** Raw stored JSON, for useSyncExternalStore (a string snapshot is stable between renders; a parsed object isn't). */
export function storedFlightsSnapshot() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function flightFromSnapshot(snapshot: string | null, id: string): Flight | null {
  if (!snapshot) return null;
  try {
    return (JSON.parse(snapshot) as Record<string, Flight>)[id] ?? null;
  } catch {
    return null;
  }
}
