import "server-only";
import { ApiError, GoogleGenAI, type Content, type FunctionCall, type FunctionDeclaration, type Part } from "@google/genai";
import type { Flight } from "@/lib/api";
import type { ChatEvent, FlightPick, SearchActivity } from "./types";

// Both are on the Gemini API free tier. The lighter model takes over when the main one is rate-limited.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:8081").replace(/\/$/, "");

/** Each SerpAPI search costs a credit, so cap how many one message can trigger. */
const MAX_SEARCHES_PER_TURN = 8;
const MAX_MODEL_CALLS_PER_TURN = 8;
const MAX_PICKS = 6;

const SYSTEM_PROMPT = `You are Skyward's flight-finding assistant. Users describe trips in plain language ("somewhere warm under $500 from the East Coast in January") and you turn that into real flight searches and a short, confident recommendation.

How to work:
- Work out the origin airports, the date or date range, the budget, and what kind of place they want. Use sensible defaults instead of asking when the request is workable: "NYC" means JFK, EWR and LGA; "the East Coast" can mean the big hubs near them (e.g. JFK, EWR, BOS, PHL, DCA); no date means a weekday about three to five weeks out; "winter" means December to February.
- Ask one short clarifying question only when you truly cannot search (for example, no idea where they are leaving from).
- Choose destinations from your own knowledge: weather in that season, typical fares and how well served the route is from their airports. For vague requests, pick 3 to 5 contrasting candidates that are usually cheap from the origin, rather than one guess.
- Search with search_flights. You can pass several origin airports in one search. Run independent searches in parallel (several function calls at once). You have at most ${MAX_SEARCHES_PER_TURN} searches per user message, so spend them well.
- Prices from search_flights are one-way, per person, in USD. If the user's budget is for a round trip, compare against roughly double the one-way fare and say so.
- When you have results, call present_options with the best 2 to ${MAX_PICKS} flights (cheapest that fits, best value, a nonstop if there is one), each with a one-line reason. Only use flight ids returned by search_flights in this turn. Then write a short wrap-up.
- If nothing fits the budget, say so plainly and show the closest options.

Style: warm, concise and practical. Write the final answer in 2 to 5 short sentences or a few bullets; the flight cards carry the details, so don't repeat every time and price. Never invent flights, prices or schedules: only cite what the tools returned. Weather and "usually cheap" are general knowledge; phrase them as typical, not guaranteed.`;

const FUNCTIONS: FunctionDeclaration[] = [
  {
    name: "search_flights",
    description:
      "Search live one-way fares (Google Flights via SerpAPI) from one or more origin airports to one destination on one date. Returns up to 8 of the cheapest options with ids you can pass to present_options. Each call costs a paid credit.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        origins: {
          type: "array",
          items: { type: "string" },
          description: "1 to 5 origin IATA airport codes, e.g. [\"JFK\", \"EWR\", \"LGA\"].",
        },
        destination: { type: "string", description: "Destination IATA airport code, e.g. \"MIA\"." },
        date: { type: "string", description: "Departure date, YYYY-MM-DD, today or later." },
      },
      required: ["origins", "destination", "date"],
    },
  },
  {
    name: "present_options",
    description: `Show the user your recommended flights as cards in the chat, in the order given (best first). Use 1 to ${MAX_PICKS} flight ids from search_flights results in this turn.`,
    parametersJsonSchema: {
      type: "object",
      properties: {
        options: {
          type: "array",
          items: {
            type: "object",
            properties: {
              flight_id: { type: "string" },
              destination_label: { type: "string", description: "Short place name, e.g. \"Miami, FL\"." },
              reason: { type: "string", description: "One short sentence on why this pick fits the request." },
            },
            required: ["flight_id", "destination_label", "reason"],
          },
        },
      },
      required: ["options"],
    },
  },
];

// ---------------------------------------------------------------------------
// Flight search with a small in-memory cache, so repeated questions don't spend credits.

const CACHE_TTL_MS = 30 * 60 * 1000;
const searchCache = new Map<string, { at: number; flights: Flight[] }>();

const IATA = /^[A-Z]{3}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function fetchFlights(origins: string[], destination: string, date: string): Promise<Flight[]> {
  const key = `${origins.join(",")}|${destination}|${date}`;
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.flights;

  const params = new URLSearchParams({ departure: origins.join(","), arrival: destination, date });
  const response = await fetch(`${BACKEND_URL}/api/flights/search?${params}`, { cache: "no-store" });
  if (!response.ok) {
    let detail = `search failed (${response.status})`;
    try {
      const body = await response.json();
      detail = body.detail || detail;
    } catch {
      // keep the status message
    }
    throw new Error(detail);
  }
  const flights = (await response.json()) as Flight[];
  searchCache.set(key, { at: Date.now(), flights });
  if (searchCache.size > 200) searchCache.delete(searchCache.keys().next().value!);
  return flights;
}

function summarize(flight: Flight) {
  return {
    id: flight.id,
    price_usd: flight.price,
    airline: flight.airline,
    from: flight.departure,
    to: flight.arrival,
    departs: flight.departureTime,
    arrives: flight.arrivalTime,
    duration: flight.duration,
    stops: flight.stops,
    layovers: flight.layovers?.map((l) => l.airport) ?? [],
  };
}

// ---------------------------------------------------------------------------

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

class MissingKeyError extends Error {}

/**
 * Runs one user turn: streams text, search progress and picks through `emit`,
 * and returns the transcript with this turn appended. Model turns are stored exactly as
 * received (including thought signatures), which Gemini needs for multi-step function calling.
 */
export async function runChatTurn(
  history: Content[],
  userMessage: string,
  emit: (event: ChatEvent) => void,
  signal: AbortSignal
): Promise<Content[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new MissingKeyError();
  const ai = new GoogleGenAI({ apiKey });

  const contents: Content[] = [
    ...history,
    { role: "user", parts: [{ text: `(Today is ${today()}.)\n\n${userMessage}` }] },
  ];

  const found = new Map<string, Flight>();
  let searchesUsed = 0;
  let wroteText = false;
  let model = MODEL;

  for (let call = 0; call < MAX_MODEL_CALLS_PER_TURN; call++) {
    let needsGap = wroteText;
    const parts: Part[] = [];

    const streamOnce = async (useModel: string) => {
      const stream = await ai.models.generateContentStream({
        model: useModel,
        contents,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          tools: [{ functionDeclarations: FUNCTIONS }],
          abortSignal: signal,
        },
      });
      for await (const chunk of stream) {
        for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
          parts.push(part);
          if (part.text && !part.thought) {
            if (needsGap) {
              emit({ type: "text", delta: "\n\n" });
              needsGap = false;
            }
            wroteText = true;
            emit({ type: "text", delta: part.text });
          }
        }
      }
    };

    try {
      await streamOnce(model);
    } catch (error) {
      // Free-tier quota hit before anything streamed: retry this step on the lighter model.
      if (error instanceof ApiError && error.status === 429 && model !== FALLBACK_MODEL && parts.length === 0) {
        model = FALLBACK_MODEL;
        await streamOnce(model);
      } else {
        throw error;
      }
    }

    if (parts.length === 0) {
      if (!wroteText) emit({ type: "text", delta: "Sorry, I didn't get a response there. Could you rephrase that?" });
      break;
    }
    contents.push({ role: "model", parts });

    const calls = parts.map((p) => p.functionCall).filter((c): c is FunctionCall => !!c);
    if (calls.length === 0) break;

    // Answer every function call, in order, in one user turn.
    const responses = await Promise.all(
      calls.map(async (fc): Promise<Part> => {
        try {
          const result = await runTool(fc);
          return { functionResponse: { id: fc.id, name: fc.name, response: { result } } };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Tool failed";
          return { functionResponse: { id: fc.id, name: fc.name, response: { error: message } } };
        }
      })
    );
    contents.push({ role: "user", parts: responses });
  }

  return contents;

  async function runTool(fc: FunctionCall): Promise<unknown> {
    const input = fc.args ?? {};

    if (fc.name === "search_flights") {
      const origins = Array.isArray(input.origins)
        ? input.origins.map((o) => String(o).trim().toUpperCase()).filter(Boolean)
        : [];
      const destination = String(input.destination ?? "").trim().toUpperCase();
      const date = String(input.date ?? "");
      if (origins.length === 0 || origins.length > 5 || !origins.every((o) => IATA.test(o))) {
        throw new Error("origins must be 1 to 5 three-letter IATA codes");
      }
      if (!IATA.test(destination)) throw new Error("destination must be a three-letter IATA code");
      if (!ISO_DATE.test(date) || date < today()) throw new Error(`date must be YYYY-MM-DD and not before ${today()}`);
      if (searchesUsed >= MAX_SEARCHES_PER_TURN) {
        throw new Error(`Search limit reached (${MAX_SEARCHES_PER_TURN} per message). Work with the results you have.`);
      }
      searchesUsed++;

      const id = fc.id || `${origins.join(",")}-${destination}-${date}-${searchesUsed}`;
      const activity: SearchActivity = { id, origins, destination, date, status: "running" };
      emit({ type: "search", search: activity });
      try {
        const flights = await fetchFlights(origins, destination, date);
        const cheapest = [...flights].sort((a, b) => a.price - b.price).slice(0, 8);
        cheapest.forEach((f) => found.set(f.id, f));
        emit({
          type: "search",
          search: { ...activity, status: "done", resultCount: flights.length, cheapest: cheapest[0]?.price },
        });
        if (cheapest.length === 0) return { results: [], note: "No flights found for this route and date." };
        return { total_found: flights.length, cheapest: cheapest.map(summarize) };
      } catch (error) {
        const message = error instanceof Error ? error.message : "search failed";
        emit({ type: "search", search: { ...activity, status: "error", error: message } });
        throw new Error(`Search failed: ${message}`);
      }
    }

    if (fc.name === "present_options") {
      const options = Array.isArray(input.options) ? input.options.slice(0, MAX_PICKS) : [];
      const picks: FlightPick[] = [];
      const missing: string[] = [];
      for (const raw of options as Record<string, unknown>[]) {
        const flight = found.get(String(raw.flight_id));
        if (!flight) {
          missing.push(String(raw.flight_id));
          continue;
        }
        picks.push({ flight, destination: String(raw.destination_label ?? flight.arrival), reason: String(raw.reason ?? "") });
      }
      if (picks.length > 0) emit({ type: "picks", picks });
      if (missing.length > 0) {
        return `Shown ${picks.length}. Unknown ids (search again this turn to show them): ${missing.join(", ")}`;
      }
      return `Shown ${picks.length} option${picks.length === 1 ? "" : "s"} to the user.`;
    }

    throw new Error(`Unknown function ${fc.name}`);
  }
}

/** Turns API errors into something safe to show in the chat. */
export function describeError(error: unknown): string {
  if (error instanceof MissingKeyError) return "The assistant isn't configured yet (missing GEMINI_API_KEY).";
  if (error instanceof ApiError) {
    if (error.status === 429) return "The assistant hit its free daily limit. Try again later.";
    if (error.status === 400 || error.status === 403) {
      return "The assistant couldn't process that (check GEMINI_API_KEY), or start a new chat and try again.";
    }
    return "The assistant had a hiccup. Please try again.";
  }
  if (error instanceof Error && error.name === "AbortError") return "Stopped.";
  return "Something went wrong. Please try again.";
}
