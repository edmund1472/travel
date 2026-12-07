"use client";

import SiteHeader from "@/components/SiteHeader";
import ChatPanel from "@/components/chat/ChatPanel";
import { useChat } from "@/components/chat/ChatProvider";
import { RefreshIcon, SparklesIcon } from "@/components/icons";

export default function ChatPage() {
  const { turns, reset, sending } = useChat();

  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-slate-50">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-24 h-96 w-96 rounded-full bg-indigo-200/40 blur-3xl" />
        <div className="absolute -right-32 bottom-24 h-96 w-96 rounded-full bg-sky-200/40 blur-3xl" />
      </div>

      <div className="relative border-b border-slate-200 bg-white/80 backdrop-blur">
        <SiteHeader />
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 pb-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-400 via-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/30">
              <SparklesIcon width={20} height={20} />
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">Skyward Assistant</h1>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${sending ? "animate-pulse bg-amber-400" : "bg-emerald-500"}`} />
                {sending ? "Searching live fares…" : "Plans trips from plain English, with live fares"}
              </p>
            </div>
          </div>
          {turns.length > 0 && (
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
            >
              <RefreshIcon width={15} height={15} />
              New chat
            </button>
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <ChatPanel variant="page" />
      </div>
    </main>
  );
}
