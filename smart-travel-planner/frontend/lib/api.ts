export const API_BASE = "http://localhost:8081";

export interface Flight {
  id: string;
  airline: string;
  airlineLogo: string;
  departure: string;
  arrival: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: number;
  price: number;
}

export interface SavedSearch {
  id: number;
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
    const message = fieldMessages.length ? fieldMessages.join("; ") : body.detail;
    return new ApiError(response.status, message || fallback, fieldErrors);
  } catch {
    return new ApiError(response.status, fallback);
  }
}

export async function searchFlights(departure: string, arrival: string, date: string): Promise<Flight[]> {
  const params = new URLSearchParams({ departure, arrival, date });
  const response = await fetch(`${API_BASE}/api/flights/search?${params.toString()}`);
  if (!response.ok) throw await toApiError(response, `Flight search failed (${response.status})`);
  return response.json();
}

export async function listSearches(): Promise<SavedSearch[]> {
  const response = await fetch(`${API_BASE}/api/flight-searches`);
  if (!response.ok) throw new Error("Unable to load saved searches");
  const data = (await response.json()) as SavedSearch[];
  return data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function saveSearch(search: NewSearch): Promise<SavedSearch> {
  const response = await fetch(`${API_BASE}/api/flight-searches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(search),
  });
  if (!response.ok) throw await toApiError(response, "Search could not be saved");
  return response.json();
}

export async function deleteSearch(id: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/flight-searches/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error("Failed to delete search");
}

/** Builds the /results URL for a search so every entry point links the same way. */
export function resultsUrl(search: Pick<NewSearch, "homeAirport" | "destinations" | "departDate" | "returnDate" | "tripDuration" | "allowLayovers">) {
  return `/results?${new URLSearchParams({
    homeAirport: search.homeAirport,
    destinations: search.destinations,
    departDate: search.departDate,
    returnDate: search.returnDate ?? "",
    tripDuration: search.tripDuration ?? "",
    allowLayovers: String(search.allowLayovers),
  }).toString()}`;
}
