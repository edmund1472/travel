import type { Content } from "@google/genai";
import { describeError, runChatTurn } from "@/lib/chat/agent";
import type { ChatEvent } from "@/lib/chat/types";

// Several model calls plus flight searches can take a while.
export const maxDuration = 120;

const MAX_MESSAGE_CHARS = 2000;
const MAX_HISTORY_MESSAGES = 80;
const MAX_HISTORY_BYTES = 400_000;

// Best-effort abuse guard: per-IP request budget, per server instance.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = Number(process.env.CHAT_HOURLY_LIMIT || 30);
const hits = new Map<string, number[]>();

function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function isContent(value: unknown): value is Content {
  if (!value || typeof value !== "object") return false;
  const m = value as { role?: unknown; parts?: unknown };
  return (m.role === "user" || m.role === "model") && Array.isArray(m.parts);
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return Response.json({ error: "You've sent a lot of messages. Take a break and try again in a bit." }, { status: 429 });
  }

  let body: { message?: unknown; history?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return Response.json({ error: "Message is required" }, { status: 400 });
  if (message.length > MAX_MESSAGE_CHARS) {
    return Response.json({ error: `Keep messages under ${MAX_MESSAGE_CHARS} characters` }, { status: 400 });
  }

  const history = Array.isArray(body.history) ? body.history : [];
  if (
    history.length > MAX_HISTORY_MESSAGES ||
    JSON.stringify(history).length > MAX_HISTORY_BYTES ||
    !history.every(isContent)
  ) {
    return Response.json({ error: "This conversation is too long. Start a new chat." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: ChatEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          // client went away
        }
      };
      try {
        const messages = await runChatTurn(history, message, emit, request.signal);
        emit({ type: "history", messages });
      } catch (error) {
        console.error("chat turn failed", error);
        emit({ type: "error", message: describeError(error) });
      } finally {
        emit({ type: "done" });
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
