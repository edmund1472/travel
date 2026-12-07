/* eslint-disable @next/next/no-img-element -- airline logos come from arbitrary SerpAPI hosts */
"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "./ChatProvider";
import { AlertIcon, CheckIcon, PlaneIcon, SendIcon, SparklesIcon, StopIcon } from "@/components/icons";
import { cityFor } from "@/lib/airports";
import { flightUrl, rememberFlight } from "@/lib/flightStore";
import { dayOffset, formatPrice, formatShortDate, formatTime, stopsLabel } from "@/lib/format";
import type { ChatTurn, FlightPick, SearchActivity } from "@/lib/chat/types";

const SUGGESTIONS = [
  "Somewhere warm under $500 from NYC this winter",
  "Cheapest weekend getaway from Boston next month",
  "A beach trip from the East Coast in February, nonstop if possible",
  "Fly me from Chicago to Europe for under $600",
];

export default function ChatPanel({ variant }: { variant: "widget" | "page" }) {
  const { turns, sending, send, stop } = useChat();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const compact = variant === "widget";

  // Keep the newest content in view while the answer streams in.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [turns]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = (text: string) => {
    if (!text.trim() || sending) return;
    send(text);
    setDraft("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className={`min-h-0 flex-1 overflow-y-auto ${compact ? "px-4 py-5" : "px-4 py-8 sm:px-6"}`}>
        {turns.length === 0 ? (
          <EmptyState compact={compact} onPick={submit} />
        ) : (
          <div className={`mx-auto space-y-6 ${compact ? "" : "max-w-3xl"}`}>
            {turns.map((turn) =>
              turn.role === "user" ? <UserBubble key={turn.id} text={turn.text} /> : <AssistantTurn key={turn.id} turn={turn} compact={compact} />
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
        className={`border-t border-slate-200/80 bg-white/80 backdrop-blur ${compact ? "p-3" : "px-4 pb-6 pt-4 sm:px-6"}`}
      >
        <div
          className={`mx-auto flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100 ${
            compact ? "" : "max-w-3xl"
          }`}
        >
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(draft);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Where do you want to go?"
            aria-label="Message the travel assistant"
            className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 [field-sizing:content]"
          />
          {sending ? (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white transition hover:bg-slate-700"
            >
              <StopIcon width={16} height={16} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30 transition hover:brightness-110 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 disabled:shadow-none"
            >
              <SendIcon width={18} height={18} />
            </button>
          )}
        </div>
        {!compact && (
          <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-slate-400">
            Live fares are one-way per person. Weather and price trends are typical, not guaranteed.
          </p>
        )}
      </form>
    </div>
  );
}

function EmptyState({ compact, onPick }: { compact: boolean; onPick: (text: string) => void }) {
  return (
    <div className={`mx-auto flex h-full flex-col justify-center ${compact ? "" : "max-w-2xl text-center"}`}>
      <span
        className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 via-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-indigo-500/30 ${
          compact ? "" : "mx-auto h-14 w-14"
        }`}
      >
        <SparklesIcon width={24} height={24} />
      </span>
      <h2 className={`mt-4 font-semibold tracking-tight text-slate-900 ${compact ? "text-lg" : "text-3xl"}`}>
        Tell me about the trip you want.
      </h2>
      <p className={`mt-2 text-slate-500 ${compact ? "text-sm" : "text-base"}`}>
        Describe the vibe, budget and where you&apos;re leaving from. I&apos;ll pick destinations that fit and search live fares.
      </p>
      <div className={`mt-6 grid gap-2 ${compact ? "" : "sm:grid-cols-2"}`}>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-700 transition hover:-translate-y-0.5 hover:border-indigo-200 hover:text-slate-900 hover:shadow-md hover:shadow-indigo-900/5"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-slate-900 px-4 py-2.5 text-sm leading-relaxed text-white">
        {text}
      </p>
    </div>
  );
}

function AssistantTurn({ turn, compact }: { turn: ChatTurn; compact: boolean }) {
  const thinking = turn.pending && !turn.text && turn.searches.length === 0;
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 text-white shadow-sm">
        <SparklesIcon width={15} height={15} />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        {thinking && <TypingDots />}

        {turn.searches.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {turn.searches.map((s) => (
              <SearchChip key={s.id} search={s} />
            ))}
          </div>
        )}

        {turn.text && <RichText text={turn.text} />}

        {turn.picks.length > 0 && (
          <div className={`grid gap-2.5 ${compact ? "" : "sm:grid-cols-2"}`}>
            {turn.picks.map((pick, i) => (
              <PickCard key={`${pick.flight.id}-${i}`} pick={pick} rank={i} />
            ))}
          </div>
        )}

        {turn.pending && !thinking && <TypingDots small />}

        {turn.error && (
          <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
            {turn.error}
          </p>
        )}
      </div>
    </div>
  );
}

function TypingDots({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 ${small ? "py-1" : "rounded-2xl bg-slate-100 px-4 py-3"}`} aria-label="Thinking">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

function SearchChip({ search }: { search: SearchActivity }) {
  const tone =
    search.status === "running"
      ? "border-indigo-200 bg-indigo-50 text-indigo-700"
      : search.status === "error"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-slate-200 bg-white text-slate-600";
  return (
    <span
      title={search.error}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${tone}`}
    >
      {search.status === "running" ? (
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-300 border-t-indigo-600" />
      ) : search.status === "error" ? (
        <AlertIcon width={12} height={12} />
      ) : (
        <CheckIcon width={12} height={12} className="text-emerald-600" />
      )}
      <span>
        {search.origins.join("·")} → {search.destination}
      </span>
      <span className="text-slate-400">{formatShortDate(search.date).replace(/^\w+, /, "")}</span>
      {search.status === "done" && (
        <span className="font-semibold text-slate-900">{search.cheapest ? `from ${formatPrice(search.cheapest)}` : "no flights"}</span>
      )}
    </span>
  );
}

function PickCard({ pick, rank }: { pick: FlightPick; rank: number }) {
  const { flight } = pick;
  const plusDays = dayOffset(flight.departureTime, flight.arrivalTime);
  return (
    <Link
      href={flightUrl(flight)}
      onClick={() => rememberFlight(flight)}
      className={`group block overflow-hidden rounded-2xl border bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/5 ${
        rank === 0 ? "border-indigo-200 ring-1 ring-indigo-100" : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-600">
            {rank === 0 && <span className="rounded-full bg-indigo-600 px-1.5 py-px text-[10px] text-white">Top pick</span>}
            <span className="truncate">{pick.destination}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">{formatShortDate(flight.departureTime.split(" ")[0])}</p>
        </div>
        <p className="text-xl font-bold tracking-tight text-slate-900">{formatPrice(flight.price)}</p>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div>
          <p className="text-sm font-semibold tabular-nums text-slate-900">{formatTime(flight.departureTime)}</p>
          <p className="text-xs font-semibold text-slate-500" title={cityFor(flight.departure)}>{flight.departure}</p>
        </div>
        <div className="flex flex-1 flex-col items-center gap-0.5">
          <span className="text-[11px] text-slate-400">{flight.duration}</span>
          <span className="relative flex w-full items-center">
            <span className="h-px flex-1 bg-slate-200" />
            <PlaneIcon width={13} height={13} className="rotate-45 text-slate-400 transition group-hover:text-indigo-500" />
            <span className="h-px flex-1 bg-slate-200" />
          </span>
          <span className={`text-[11px] font-medium ${flight.stops === 0 ? "text-emerald-600" : "text-amber-600"}`}>{stopsLabel(flight.stops)}</span>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums text-slate-900">
            {formatTime(flight.arrivalTime)}
            {plusDays > 0 && <sup className="ml-0.5 text-[10px] text-rose-500">+{plusDays}</sup>}
          </p>
          <p className="text-xs font-semibold text-slate-500" title={cityFor(flight.arrival)}>{flight.arrival}</p>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-dashed border-slate-200 pt-3">
        {flight.airlineLogo ? (
          <img src={flight.airlineLogo} alt="" className="h-5 w-5 shrink-0 object-contain" />
        ) : (
          <PlaneIcon width={14} height={14} className="shrink-0 text-slate-400" />
        )}
        <p className="min-w-0 flex-1 text-xs leading-snug text-slate-600">
          <span className="font-medium text-slate-800">{flight.airline}</span>
          {pick.reason && <> · {pick.reason}</>}
        </p>
      </div>
    </Link>
  );
}

/** Minimal markdown: paragraphs, "- " bullets and **bold**. */
function RichText({ text }: { text: string }) {
  const blocks: { type: "p" | "ul"; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)/);
    if (bullet) {
      const last = blocks[blocks.length - 1];
      if (last?.type === "ul") last.lines.push(bullet[1]);
      else blocks.push({ type: "ul", lines: [bullet[1]] });
    } else if (line.trim()) {
      const last = blocks[blocks.length - 1];
      if (last?.type === "p") last.lines.push(line);
      else blocks.push({ type: "p", lines: [line] });
    } else {
      blocks.push({ type: "p", lines: [] });
    }
  }
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700">
      {blocks
        .filter((b) => b.lines.length > 0)
        .map((b, i) =>
          b.type === "ul" ? (
            <ul key={i} className="list-disc space-y-1 pl-5 marker:text-indigo-400">
              {b.lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l} />
                </li>
              ))}
            </ul>
          ) : (
            <p key={i}>
              {b.lines.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  <Inline text={l} />
                </Fragment>
              ))}
            </p>
          )
        )}
    </div>
  );
}

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
          <strong key={i} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <Fragment key={i}>{part.replace(/^#+\s*/, "")}</Fragment>
        )
      )}
    </>
  );
}
