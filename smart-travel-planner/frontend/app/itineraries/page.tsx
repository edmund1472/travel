"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import NextLegForm from "@/components/NextLegForm";
import SiteHeader from "@/components/SiteHeader";
import { AlertIcon, CheckIcon, MapIcon, PencilIcon, PlusIcon, SearchIcon, TrashIcon, XIcon } from "@/components/icons";
import {
  ApiError,
  createItinerary,
  deleteItinerary,
  listItineraries,
  removeFlightFromItinerary,
  renameItinerary,
  type Flight,
  type Itinerary,
} from "@/lib/api";
import { cityFor } from "@/lib/airports";
import { flightUrl, rememberFlight } from "@/lib/flightStore";
import { dayOffset, durationMinutes, formatDate, formatMinutes, formatPrice, formatShortDate, formatTime, stopsLabel } from "@/lib/format";

const errorMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

interface Summary {
  price: number;
  flights: number;
  travelMinutes: number;
  stops: number;
  emissionsKg: number | null;
  start: string | null;
  end: string | null;
}

function summarize(itinerary: Itinerary): Summary {
  const flights = itinerary.flights.map((f) => f.flight);
  const emissions = flights.map((f) => f.emissionsKg);
  return {
    price: flights.reduce((sum, f) => sum + f.price, 0),
    flights: flights.length,
    travelMinutes: flights.reduce((sum, f) => sum + durationMinutes(f.duration), 0),
    stops: flights.reduce((sum, f) => sum + f.stops, 0),
    // Only meaningful if every flight reported a number.
    emissionsKg: emissions.length && emissions.every((e) => e != null) ? emissions.reduce((a, b) => a! + b!, 0) : null,
    start: flights[0]?.departureTime ?? null,
    end: flights.at(-1)?.arrivalTime ?? null,
  };
}

function tripDates(s: Summary) {
  if (!s.start || !s.end) return "—";
  const start = s.start.split(" ")[0];
  const end = s.end.split(" ")[0];
  return start === end ? formatDate(start) : `${formatDate(start, { month: "short", day: "numeric" })} – ${formatDate(end)}`;
}

export default function ItinerariesPage() {
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [compareIds, setCompareIds] = useState<number[]>([]);

  useEffect(() => {
    listItineraries()
      .then(setItineraries)
      .catch((err) => setError(errorMessage(err, "Couldn't load your itineraries. Is the backend running on port 8081?")))
      .finally(() => setLoading(false));
  }, []);

  const replace = (updated: Itinerary) => setItineraries((list) => list.map((i) => (i.id === updated.id ? updated : i)));

  // Wraps a mutation so every action reports failures the same way.
  const run = async (action: () => Promise<void>, fallback: string) => {
    setError("");
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, fallback));
    }
  };

  const create = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    void run(async () => {
      const created = await createItinerary(name);
      setItineraries((list) => [created, ...list]);
      setNewName("");
    }, "Couldn't create the itinerary.").finally(() => setCreating(false));
  };

  const remove = (itinerary: Itinerary) => {
    if (!window.confirm(`Delete "${itinerary.name}" and its ${itinerary.flights.length} flight(s)?`)) return;
    void run(async () => {
      await deleteItinerary(itinerary.id);
      setItineraries((list) => list.filter((i) => i.id !== itinerary.id));
      setCompareIds((ids) => ids.filter((id) => id !== itinerary.id));
    }, "Couldn't delete the itinerary.");
  };

  const toggleCompare = (id: number) =>
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const compared = itineraries.filter((i) => compareIds.includes(i.id));

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <SiteHeader />
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-8 pt-6 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
          <div>
            <p className="text-sm font-semibold text-indigo-600">Plan your trip</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">Itineraries</h1>
            <p className="mt-1 text-slate-500">
              {loading ? "Loading…" : "Collect flights into trips. Tick two or more to compare them side by side."}
            </p>
          </div>
          <form onSubmit={create} className="flex gap-2 sm:w-96">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={80}
              placeholder="New itinerary, e.g. Japan in April"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            <button
              type="submit"
              disabled={!newName.trim() || creating}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <PlusIcon width={16} height={16} /> Create
            </button>
          </form>
        </div>
      </div>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            <AlertIcon width={16} height={16} /> {error}
          </p>
        )}

        {compared.length >= 2 && <Comparison itineraries={compared} onClose={() => setCompareIds([])} />}
        {compared.length === 1 && (
          <p className="rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-800">Pick one more itinerary to compare.</p>
        )}

        {loading ? (
          [0, 1].map((i) => <div key={i} className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />)
        ) : itineraries.length === 0 && !error ? (
          <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-500">
              <MapIcon width={28} height={28} />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">No itineraries yet</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Create one above, or open any flight from your search results and add it to a new itinerary.
            </p>
            <Link href="/" className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
              Search flights
            </Link>
          </div>
        ) : (
          itineraries.map((itinerary) => (
            <ItineraryCard
              key={itinerary.id}
              itinerary={itinerary}
              comparing={compareIds.includes(itinerary.id)}
              onToggleCompare={() => toggleCompare(itinerary.id)}
              onDelete={() => remove(itinerary)}
              onRename={(name) => run(async () => replace(await renameItinerary(itinerary.id, name)), "Couldn't rename the itinerary.")}
              onRemoveFlight={(flightRowId) =>
                run(async () => replace(await removeFlightFromItinerary(itinerary.id, flightRowId)), "Couldn't remove the flight.")
              }
            />
          ))
        )}
      </div>
    </main>
  );
}

function ItineraryCard({
  itinerary,
  comparing,
  onToggleCompare,
  onDelete,
  onRename,
  onRemoveFlight,
}: {
  itinerary: Itinerary;
  comparing: boolean;
  onToggleCompare: () => void;
  onDelete: () => void;
  onRename: (name: string) => Promise<void>;
  onRemoveFlight: (flightRowId: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(itinerary.name);
  const [planningNext, setPlanningNext] = useState(false);
  const last = itinerary.flights.at(-1)?.flight;
  const summary = useMemo(() => summarize(itinerary), [itinerary]);

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim() && name.trim() !== itinerary.name) await onRename(name.trim());
    setEditing(false);
  };

  return (
    <article className={`rounded-2xl border bg-white ${comparing ? "border-indigo-300 ring-2 ring-indigo-100" : "border-slate-200"}`}>
      <header className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {editing ? (
            <form onSubmit={saveName} className="flex gap-2">
              <input
                autoFocus
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && (setName(itinerary.name), setEditing(false))}
                className="rounded-lg border border-slate-200 px-2 py-1 text-lg font-semibold text-slate-900 focus:border-indigo-400 focus:outline-none"
              />
              <button type="submit" className="rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white">
                Save
              </button>
            </form>
          ) : (
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <span className="truncate">{itinerary.name}</span>
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label="Rename itinerary"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <PencilIcon width={14} height={14} />
              </button>
            </h2>
          )}
          <p className="text-sm text-slate-500">
            {tripDates(summary)} · {summary.flights} flight{summary.flights === 1 ? "" : "s"}
            {summary.price > 0 && (
              <>
                {" · "}
                <span className="font-semibold text-slate-900">{formatPrice(summary.price)}</span> total
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onToggleCompare}
            aria-pressed={comparing}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition ${
              comparing ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {comparing && <CheckIcon width={14} height={14} />} Compare
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <TrashIcon width={14} height={14} /> Delete
          </button>
        </div>
      </header>

      {itinerary.flights.length === 0 && !planningNext ? (
        <div className="flex flex-col items-center gap-3 p-8 text-center text-sm text-slate-500">
          No flights yet.
          <button
            type="button"
            onClick={() => setPlanningNext(true)}
            className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-500"
          >
            <SearchIcon width={14} height={14} /> Find the first flight
          </button>
        </div>
      ) : (
        <ol className="p-5">
          {itinerary.flights.map(({ id, flight }, i) => {
            const next = itinerary.flights[i + 1]?.flight;
            return (
              <li key={id}>
                <FlightRow flight={flight} onRemove={() => onRemoveFlight(id)} />
                {next && <Gap from={flight} to={next} />}
              </li>
            );
          })}
        </ol>
      )}

      {/* Next leg: starts where the trip currently ends. */}
      {(itinerary.flights.length > 0 || planningNext) && (
        <div className="border-t border-slate-100 p-5">
          {planningNext ? (
            <NextLegForm
              itinerary={itinerary}
              from={last ? [last.arrival] : []}
              date={last ? last.arrivalTime.split(" ")[0] : ""}
              onCancel={() => setPlanningNext(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlanningNext(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <PlusIcon width={16} height={16} /> Add next leg{last && ` from ${cityFor(last.arrival)}`}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function FlightRow({ flight, onRemove }: { flight: Flight; onRemove: () => void }) {
  return (
    <div className="group flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-slate-50 sm:gap-4 sm:px-3">
      <div className="w-10 shrink-0 text-center sm:w-16">
        <p className="text-xs font-semibold uppercase text-indigo-600">{formatDate(flight.departureTime.split(" ")[0], { month: "short" })}</p>
        <p className="text-xl font-semibold text-slate-900">{formatDate(flight.departureTime.split(" ")[0], { day: "numeric" })}</p>
      </div>
      <Link href={flightUrl(flight)} onClick={() => rememberFlight(flight)} className="min-w-0 flex-1">
        <p className="font-semibold text-slate-900 group-hover:text-indigo-600">
          {flight.departure} → {flight.arrival}{" "}
          <span className="hidden font-normal text-slate-500 sm:inline">
            · {cityFor(flight.departure)} to {cityFor(flight.arrival)}
          </span>
        </p>
        <p className="text-sm text-slate-500">
          {formatTime(flight.departureTime)} – {formatTime(flight.arrivalTime)} · {flight.duration} · {stopsLabel(flight.stops)} ·{" "}
          {flight.airline}
        </p>
      </Link>
      <p className="shrink-0 font-semibold text-slate-900">{formatPrice(flight.price)}</p>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove flight from itinerary"
        className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
      >
        <XIcon width={16} height={16} />
      </button>
    </div>
  );
}

/** What happens between two flights: a stay somewhere, or a warning that they don't connect. */
function Gap({ from, to }: { from: Flight; to: Flight }) {
  const nights = dayOffset(from.arrivalTime, to.departureTime);
  const sameCity = from.arrival === to.departure || (cityFor(from.arrival) && cityFor(from.arrival) === cityFor(to.departure));

  if (to.departureTime < from.arrivalTime) {
    return <GapNote tone="rose">These flights overlap: the next one leaves before this one lands.</GapNote>;
  }
  if (!sameCity) {
    return (
      <GapNote tone="amber">
        You land in {cityFor(from.arrival) || from.arrival} but the next flight leaves from {cityFor(to.departure) || to.departure}.
      </GapNote>
    );
  }
  return (
    <GapNote tone="slate">
      {nights === 0 ? "Same-day connection" : `${nights} night${nights === 1 ? "" : "s"}`} in {cityFor(from.arrival) || from.arrival}
    </GapNote>
  );
}

function GapNote({ children, tone }: { children: React.ReactNode; tone: "slate" | "amber" | "rose" }) {
  const tones = {
    slate: "text-slate-500 border-slate-200",
    amber: "text-amber-700 border-amber-300 bg-amber-50",
    rose: "text-rose-700 border-rose-300 bg-rose-50",
  };
  return <p className={`my-1 ml-12 rounded-lg sm:ml-[5.25rem] border border-dashed px-3 py-1.5 text-xs font-medium ${tones[tone]}`}>{children}</p>;
}

function Comparison({ itineraries, onClose }: { itineraries: Itinerary[]; onClose: () => void }) {
  const summaries = itineraries.map(summarize);

  // Lower is better for every metric; the winner of each row is highlighted.
  const rows: Array<{ label: string; value: (s: Summary) => number | null; format: (s: Summary) => string }> = [
    { label: "Total price", value: (s) => s.price || null, format: (s) => formatPrice(s.price) },
    { label: "Time traveling", value: (s) => s.travelMinutes || null, format: (s) => (s.travelMinutes ? formatMinutes(s.travelMinutes) : "—") },
    { label: "Layovers", value: (s) => (s.flights ? s.stops : null), format: (s) => (s.flights ? String(s.stops) : "—") },
    { label: "Emissions", value: (s) => s.emissionsKg, format: (s) => (s.emissionsKg != null ? `${s.emissionsKg} kg CO₂e` : "—") },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">Comparing {itineraries.length} itineraries</h2>
        <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-900">
          Clear
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="bg-slate-50 text-left">
              <th className="w-36 px-5 py-3 font-medium text-slate-500" />
              {itineraries.map((i) => (
                <th key={i.id} className="px-5 py-3 font-semibold text-slate-900">
                  {i.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-5 py-3 text-slate-500">Dates</td>
              {summaries.map((s, i) => (
                <td key={i} className="px-5 py-3 text-slate-800">
                  {s.start ? `${formatShortDate(s.start.split(" ")[0])} → ${formatShortDate(s.end!.split(" ")[0])}` : "—"}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-5 py-3 text-slate-500">Flights</td>
              {summaries.map((s, i) => (
                <td key={i} className="px-5 py-3 text-slate-800">
                  {s.flights}
                </td>
              ))}
            </tr>
            {rows.map((row) => {
              const values = summaries.map(row.value);
              const known = values.filter((v): v is number => v != null);
              const best = known.length > 1 ? Math.min(...known) : null;
              return (
                <tr key={row.label}>
                  <td className="px-5 py-3 text-slate-500">{row.label}</td>
                  {summaries.map((s, i) => {
                    const winner = best !== null && values[i] === best && known.some((v) => v !== best);
                    return (
                      <td key={i} className={`px-5 py-3 ${winner ? "font-semibold text-emerald-700" : "text-slate-800"}`}>
                        {row.format(s)}
                        {winner && <CheckIcon width={14} height={14} className="ml-1 inline" />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
