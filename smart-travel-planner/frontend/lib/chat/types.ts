import type { Flight } from "@/lib/api";

/** A flight the assistant picked to show the user, with its one-line reason. */
export interface FlightPick {
  flight: Flight;
  /** Short label for the destination, e.g. "Miami, FL". */
  destination: string;
  reason: string;
}

/** One search the agent ran, shown as a status chip while it works. */
export interface SearchActivity {
  id: string;
  origins: string[];
  destination: string;
  date: string;
  status: "running" | "done" | "error";
  /** Cheapest fare found, once done. */
  cheapest?: number;
  resultCount?: number;
  error?: string;
}

/**
 * Events the /api/chat route streams back, one JSON object per line.
 * `history` carries the full Gemini transcript (function calls and thought signatures included);
 * the client stores it as-is and sends it back next turn, so the conversation stays append-only.
 */
export type ChatEvent =
  | { type: "text"; delta: string }
  | { type: "search"; search: SearchActivity }
  | { type: "picks"; picks: FlightPick[] }
  | { type: "history"; messages: unknown[] }
  | { type: "error"; message: string }
  | { type: "done" };

/** What the UI renders for one turn. */
export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  searches: SearchActivity[];
  picks: FlightPick[];
  error?: string;
  pending?: boolean;
}
