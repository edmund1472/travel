"use client";

import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { MessageIcon, PlaneIcon, SendIcon, XIcon } from "./icons";

interface ChatContextValue {
  open: boolean;
  toggle: () => void;
  close: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat must be used inside <ChatProvider>");
  return ctx;
}

interface Message {
  id: number;
  from: "user" | "bot";
  text: string;
}

const greeting: Message = {
  id: 0,
  from: "bot",
  text: "Hi! I'm the Skyward assistant. Ask me anything about planning your trip.",
};

// Placeholder until the chat is wired to a backend endpoint.
function replyTo(text: string) {
  const t = text.toLowerCase();
  if (t.includes("history")) return "You can find your past searches on the History page.";
  if (t.includes("flight") || t.includes("search"))
    return "Pick a home airport, add a few destinations and dates on the Search page, and I'll compare them for you.";
  return "Thanks for your message! Live chat support is coming soon.";
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value: ChatContextValue = {
    open,
    toggle: () => setOpen((o) => !o),
    close: () => setOpen(false),
  };

  return (
    <ChatContext.Provider value={value}>
      {children}
      <ChatWidget />
    </ChatContext.Provider>
  );
}

function ChatWidget() {
  const { open, close } = useChat();
  const [messages, setMessages] = useState<Message[]>([greeting]);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m, { id: Date.now(), from: "user", text }]);
    setDraft("");
    setTyping(true);
    setTimeout(() => {
      setMessages((m) => [...m, { id: Date.now(), from: "bot", text: replyTo(text) }]);
      setTyping(false);
    }, 700);
  };

  return (
    <div
      role="dialog"
      aria-label="Chat"
      aria-hidden={!open}
      className={`fixed bottom-4 right-4 z-[60] flex h-[min(32rem,calc(100vh-6rem))] w-[calc(100vw-2rem)] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 transition duration-200 sm:bottom-6 sm:right-6 sm:w-96 ${
        open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0"
      }`}
    >
      <div className="flex items-center justify-between bg-gradient-to-br from-sky-500 to-indigo-600 px-4 py-3 text-white">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20">
            <PlaneIcon width={18} height={18} />
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight">Skyward Assistant</p>
            <p className="text-xs text-white/75">Usually replies instantly</p>
          </div>
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close chat"
          tabIndex={open ? 0 : -1}
          className="grid h-8 w-8 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
        >
          <XIcon width={18} height={18} />
        </button>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-4">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.from === "user" ? "justify-end" : "justify-start"}`}>
            <p
              className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                m.from === "user"
                  ? "rounded-br-md bg-indigo-600 text-white"
                  : "rounded-bl-md border border-slate-200 bg-white text-slate-800"
              }`}
            >
              {m.text}
            </p>
          </div>
        ))}
        {typing && (
          <div className="flex justify-start">
            <span className="flex gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-3.5 py-3">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </span>
          </div>
        )}
      </div>

      <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message…"
          tabIndex={open ? 0 : -1}
          className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={!draft.trim()}
          tabIndex={open ? 0 : -1}
          className="grid h-9 w-9 place-items-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-40"
        >
          <SendIcon width={16} height={16} />
        </button>
      </form>
    </div>
  );
}

export function ChatButton({ dark }: { dark: boolean }) {
  const { open, toggle } = useChat();
  const tone = dark
    ? open
      ? "bg-white/15 text-white"
      : "text-white/70 hover:bg-white/10 hover:text-white"
    : open
      ? "bg-slate-900 text-white"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={open ? "Close chat" : "Open chat"}
      aria-expanded={open}
      className={`grid h-9 w-9 place-items-center rounded-full transition ${tone}`}
    >
      <MessageIcon width={18} height={18} />
    </button>
  );
}
