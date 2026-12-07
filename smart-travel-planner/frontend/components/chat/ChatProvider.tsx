"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ChatEvent, ChatTurn } from "@/lib/chat/types";

interface ChatState {
  turns: ChatTurn[];
  sending: boolean;
  send: (text: string) => void;
  stop: () => void;
  reset: () => void;
}

const ChatContext = createContext<ChatState | null>(null);

const STORAGE_KEY = "skyward:chat";

interface Stored {
  turns: ChatTurn[];
  history: unknown[];
}

function load(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Stored;
      if (Array.isArray(parsed.turns) && Array.isArray(parsed.history)) return parsed;
    }
  } catch {
    // ignore
  }
  return { turns: [], history: [] };
}

function save(state: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: the chat still works for this visit
  }
}

const newId = () => Math.random().toString(36).slice(2, 10);

/** Holds the one conversation shared by the floating widget and the /chat page. */
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [sending, setSending] = useState(false);
  // The full Gemini transcript (function calls + thought signatures). Only ever appended to.
  const history = useRef<unknown[]>([]);
  const abort = useRef<AbortController | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const stored = load();
    history.current = stored.history;
    // A reload mid-answer leaves a pending turn behind; settle it.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring from localStorage after mount
    setTurns(stored.turns.map((t) => (t.pending ? { ...t, pending: false, error: t.error ?? "Interrupted." } : t)));
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (loaded.current) save({ turns, history: history.current });
  }, [turns]);

  const updateAssistant = (id: string, fn: (t: ChatTurn) => ChatTurn) =>
    setTurns((all) => all.map((t) => (t.id === id ? fn(t) : t)));

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || sending) return;

      const assistantId = newId();
      setTurns((all) => [
        ...all,
        { id: newId(), role: "user", text, searches: [], picks: [] },
        { id: assistantId, role: "assistant", text: "", searches: [], picks: [], pending: true },
      ]);
      setSending(true);
      const controller = new AbortController();
      abort.current = controller;

      const handle = (event: ChatEvent) => {
        switch (event.type) {
          case "text":
            updateAssistant(assistantId, (t) => ({ ...t, text: t.text + event.delta }));
            break;
          case "search":
            updateAssistant(assistantId, (t) => {
              const exists = t.searches.some((s) => s.id === event.search.id);
              return {
                ...t,
                searches: exists
                  ? t.searches.map((s) => (s.id === event.search.id ? event.search : s))
                  : [...t.searches, event.search],
              };
            });
            break;
          case "picks":
            updateAssistant(assistantId, (t) => ({ ...t, picks: [...t.picks, ...event.picks] }));
            break;
          case "history":
            history.current = event.messages;
            break;
          case "error":
            updateAssistant(assistantId, (t) => ({ ...t, error: event.message }));
            break;
        }
      };

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, history: history.current }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          let message = "The assistant is unavailable right now.";
          try {
            message = (await response.json()).error ?? message;
          } catch {
            // keep default
          }
          handle({ type: "error", message });
        } else {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            for (const line of lines) {
              if (!line.trim()) continue;
              try {
                handle(JSON.parse(line) as ChatEvent);
              } catch {
                // skip a malformed line
              }
            }
          }
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          handle({ type: "error", message: "Couldn't reach the assistant. Check your connection and try again." });
        }
      } finally {
        updateAssistant(assistantId, (t) => ({ ...t, pending: false }));
        setSending(false);
        abort.current = null;
      }
    },
    [sending]
  );

  const stop = useCallback(() => abort.current?.abort(), []);

  const reset = useCallback(() => {
    abort.current?.abort();
    history.current = [];
    setTurns([]);
  }, []);

  return <ChatContext.Provider value={{ turns, sending, send, stop, reset }}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used inside ChatProvider");
  return ctx;
}
