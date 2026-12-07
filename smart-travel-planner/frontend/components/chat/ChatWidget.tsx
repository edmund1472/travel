"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ChatPanel from "./ChatPanel";
import { useChat } from "./ChatProvider";
import { ChatIcon, ExpandIcon, RefreshIcon, SparklesIcon, XIcon } from "@/components/icons";

/** Floating assistant button (bottom right) that opens the chat in a popover. Hidden on /chat itself. */
export default function ChatWidget() {
  const pathname = usePathname();
  const { turns, reset, sending } = useChat();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (pathname === "/chat") return null;

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label="Travel assistant"
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-50 sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(640px,calc(100vh-8rem))] sm:w-[400px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-2xl sm:shadow-slate-900/20 [animation:chat-pop_180ms_ease-out]"
        >
          <header className="relative flex items-center gap-3 overflow-hidden bg-slate-950 px-4 py-3.5 text-white">
            <div className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full bg-indigo-600/50 blur-2xl" />
            <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-sky-500/40 blur-2xl" />
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 shadow-lg shadow-indigo-500/30">
              <SparklesIcon width={18} height={18} />
            </span>
            <div className="relative min-w-0 flex-1">
              <p className="text-sm font-semibold">Skyward Assistant</p>
              <p className="flex items-center gap-1.5 text-xs text-slate-300">
                <span className={`h-1.5 w-1.5 rounded-full ${sending ? "animate-pulse bg-amber-400" : "bg-emerald-400"}`} />
                {sending ? "Searching fares…" : "Finds flights that fit your plans"}
              </p>
            </div>
            <div className="relative flex items-center gap-0.5">
              {turns.length > 0 && (
                <HeaderButton label="New chat" onClick={reset}>
                  <RefreshIcon width={16} height={16} />
                </HeaderButton>
              )}
              <Link
                href="/chat"
                onClick={() => setOpen(false)}
                aria-label="Open full page"
                title="Open full page"
                className="grid h-8 w-8 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <ExpandIcon width={16} height={16} />
              </Link>
              <HeaderButton label="Close" onClick={() => setOpen(false)}>
                <XIcon width={18} height={18} />
              </HeaderButton>
            </div>
          </header>
          <div className="min-h-0 flex-1">
            <ChatPanel variant="widget" />
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close assistant" : "Open travel assistant"}
        className={`group fixed bottom-6 right-6 z-50 items-center gap-2 rounded-full bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-600 p-4 text-white shadow-xl shadow-indigo-600/30 transition hover:scale-105 hover:shadow-2xl hover:shadow-indigo-600/40 ${
          open ? "hidden sm:flex" : "flex"
        }`}
      >
        <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-indigo-500/30 [animation-iteration-count:3]" />
        {open ? <XIcon width={22} height={22} /> : <ChatIcon width={22} height={22} />}
        {!open && turns.length === 0 && (
          <span className="hidden pr-1 text-sm font-semibold sm:inline">Ask AI</span>
        )}
      </button>
    </>
  );
}

function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
    >
      {children}
    </button>
  );
}
