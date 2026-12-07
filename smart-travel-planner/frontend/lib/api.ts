import { clearSession, sessionToken, type SessionUser } from "./session";

/** Same-origin proxy to the Spring Boot API (see the rewrite in next.config.ts). */
export const API_BASE = "/backend";

export interface FlightSegment {
  airline: string;
  airlineLogo: string;
  flightNumber: string;
  departureAirport: string;
  departureAirportName: string;
  departureTime: string;
  arrivalAirport: string;
  arrivalAirportName: string;
  arrivalTime: string;
  duration: string;
  airplane: string;
  travelClass: string;
  legroom: string;
  overnight: boolean;
  oftenDelayed: boolean;
  amenities: string[];
}

export interface Layover {
  airport: string;
  airportName: string;
  duration: string;
  overnight: boolean;
}

export interface Flight {
  /** Unique within a search: flight numbers + departure time. */
  id: string;
  /** Display string, e.g. "AA 100 · AA 2201". */
  flightNumbers: string;
  airline: string;
  airlineLogo: string;
  departure: string;
  arrival: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  price: number;
  segments: FlightSegment[];
  layovers: Layover[];
  emissionsKg: number | null;
  typicalEmissionsKg: number | null;
  bookingUrl: string;
}

export interface ItineraryFlight {
  /** Row id inside the itinerary (used to remove it), not the flight's own id. */
  id: number;
  addedAt: string;
  flight: Flight;
}

export interface Itinerary {
  id: number;
  name: string;
  createdAt: string;
  flights: ItineraryFlight[];
}

export interface SavedSearch {
  id: number;
  /** One or more comma-separated airport codes. */
  homeAirport: string;
  destinations: string;
  departDate: string;
  returnDate: string | null;
  tripDuration: string;
  customDays: string | null;
  allowLayovers: boolean;
  createdAt: string;
}

export type NewSearch = Omit<SavedSearch, "id" | "createdAt">;

/** Error returned by the backend, carrying its HTTP status and user-facing message. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Per-field validation messages, e.g. `{ date: ["can't be in the past"] }`. */
    public readonly fieldErrors: Record<string, string[]> = {}
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Reads the backend's problem-detail body ({ detail, errors }) into an ApiError. */
async function toApiError(response: Response, fallback: string): Promise<ApiError> {
  try {
    const body = await response.json();
    const fieldErrors: Record<string, string[]> = body.errors ?? {};
    const fieldMessages = Object.entries(fieldErrors).map(([field, msgs]) => `${field} ${msgs.join(", ")}`);
    const message = fieldMessages.length ? fieldMessages.join("; ") : body.detail ?? body.error;
    return new ApiError(response.status, message || fallback, fieldErrors);
  } catch {
    return new ApiError(response.status, fallback);
  }
}

/**
 * fetch() for our API: attaches the login token (if any) as "Authorization: Bearer <token>".
 * If the backend says the token is no longer valid, the session is cleared and the user is
 * sent back to the login page. A network failure becomes ApiError with status 0.
 */
async function apiFetch(path: string, init: RequestInit = {}) {
  const token = sessionToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "We couldn't reach the server. Please try again in a moment.");
  }
  if (response.status === 401 && token) {
    clearSession();
    window.location.assign("/login?expired=1");
  }
  return response;
}

export interface AuthResult {
  token: string;
  user: SessionUser;
}

async function authRequest(path: "login" | "register", email: string, password: string): Promise<AuthResult> {
  const response = await apiFetch(`/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw await toApiError(response, "Something went wrong. Please try again.");
  return response.json();
}

export const login = (email: string, password: string) => authRequest("login", email, password);
export const register = (email: string, password: string) => authRequest("register", email, password);

/** Asks the backend who a token belongs to. Throws ApiError with status 401 if it's no longer valid. */
export async function fetchMe(token: string): Promise<SessionUser> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new ApiError(0, "We couldn't reach the server. Please try again in a moment.");
  }
  if (!response.ok) throw await toApiError(response, "Couldn't check your session.");
  return response.json();
}

export async function searchFlights(departure: string, arrival: string, date: string): Promise<Flight[]> {
  const params = new URLSearchParams({ departure, arrival, date });
  const response = await apiFetch(`/api/flights/search?${params.toString()}`);
  if (!response.ok) throw await toApiError(response, `Flight search failed (${response.status})`);
  return response.json();
}

export async function listSearches(): Promise<SavedSearch[]> {
  const response = await apiFetch("/api/flight-searches");
  if (!response.ok) throw new Error("Unable to load saved searches");
  const data = (await response.json()) as SavedSearch[];
  return data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function saveSearch(search: NewSearch): Promise<SavedSearch> {
  const response = await apiFetch("/api/flight-searches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(search),
  });
  if (!response.ok) throw await toApiError(response, "Search could not be saved");
  return response.json();
}

export async function deleteSearch(id: number): Promise<void> {
  const response = await apiFetch(`/api/flight-searches/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete search");
}

/** Builds the /results URL for a search so every entry point links the same way. */
export function resultsUrl(
  search: Pick<NewSearch, "homeAirport" | "destinations" | "departDate" | "returnDate" | "tripDuration" | "allowLayovers">,
  itineraryId?: number
) {
  const params = new URLSearchParams({
    homeAirport: search.homeAirport,
    destinations: search.destinations,
    departDate: search.departDate,
    returnDate: search.returnDate ?? "",
    tripDuration: search.tripDuration ?? "",
    allowLayovers: String(search.allowLayovers),
  });
  if (itineraryId) params.set("itinerary", String(itineraryId));
  return `/results?${params.toString()}`;
}

async function send<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
  const response = await apiFetch(path, {
    ...init,
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!response.ok) throw await toApiError(response, fallback);
  return response.status === 204 ? (undefined as T) : response.json();
}

export function getItinerary(id: number) {
  return send<Itinerary>(`/api/itineraries/${id}`, {}, "Couldn't load the itinerary");
}

export function listItineraries() {
  return send<Itinerary[]>("/api/itineraries", {}, "Couldn't load your itineraries");
}

export function createItinerary(name: string) {
  return send<Itinerary>("/api/itineraries", { method: "POST", body: JSON.stringify({ name }) }, "Couldn't create the itinerary");
}

export function renameItinerary(id: number, name: string) {
  return send<Itinerary>(`/api/itineraries/${id}`, { method: "PUT", body: JSON.stringify({ name }) }, "Couldn't rename the itinerary");
}

export function deleteItinerary(id: number) {
  return send<void>(`/api/itineraries/${id}`, { method: "DELETE" }, "Couldn't delete the itinerary");
}

export function addFlightToItinerary(id: number, flight: Flight) {
  return send<Itinerary>(`/api/itineraries/${id}/flights`, { method: "POST", body: JSON.stringify(flight) }, "Couldn't add the flight");
}

export function removeFlightFromItinerary(id: number, itineraryFlightId: number) {
  return send<Itinerary>(`/api/itineraries/${id}/flights/${itineraryFlightId}`, { method: "DELETE" }, "Couldn't remove the flight");
}
